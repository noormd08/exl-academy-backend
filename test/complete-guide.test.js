const { readFileSync } = require('node:fs')
const path = require('node:path')
const { Readable } = require('node:stream')
const { EventEmitter } = require('node:events')
const nunjucks = require('nunjucks')
const { loadRoleContext } = require('../actions/mock-profile/context')
const { loadDetailData } = require('../actions/mock-detail-pages/api')
const { buildSuggestedCohortsData } = require('../actions/shared/default-blocks')
const {
  buildGuideRequest, resolveGuideResponse, structuredGuideRequest, resolveStructuredGuideResponse, generateCompleteGuideContent,
  COHORT_PRESENTATION_CAPABILITY, GUIDE_BLOCKS, ADAPTIVE_PRESENTATIONS, KNOWN_DELIVERY_FORMATS
} = require('../actions/ai-content/complete-guide')
const { buildCompleteGuideEvents, streamCompleteGuideEvents } = require('../actions/ai-content/complete-guide-page')
const { createServer } = require('../scripts/mock-for-you')

const guide = readFileSync(path.join(__dirname, '../docs/EXL_Academy_Complete_Block_Guide.md'), 'utf8')
const template = readFileSync(path.join(__dirname, '../docs/exl-block-guide.njk'), 'utf8')
const templateEnvironment = new nunjucks.Environment(null, { autoescape: false, throwOnUndefined: true })

function modelOutput (sections) {
  return sections.map(({ block, items }) => JSON.stringify({
    block, rows: items.map(value => [[{ type: 'token', value: `{{candidate:${value}}}` }]])
  })).join('\n===\n')
}

function adaptiveModelOutput (sections) {
  return sections.map(({ block, items, presentation }) => JSON.stringify({
    block,
    rows: items.map(value => [[{ type: 'token', value: `{{candidate:${value}}}` }]]),
    ...(presentation === undefined ? {} : { presentation })
  })).join('\n===\n')
}

function roleWithDetailedPath () {
  const context = structuredClone(loadRoleContext('DEMO_USER_012'))
  const enrolled = context.learnerContext.activity.enrollments
  const program = enrolled.find(item => item.type === 'learningProgram')
  context.learnerContext.activity.enrollments = enrolled.filter(item =>
    item.type !== 'learningProgram' || item.loId === program.loId)
  context.learnerContext.learning.programs = context.learnerContext.learning.programs.filter(item => item.loId === program.loId)
  const started = enrolled.find(item => item.type === 'course' && item.state === 'STARTED')
  const catalogProgram = context.learnerContext.catalog.learningPrograms.find(item => item.id === program.loId)
  const evidence = context.learnerContext.learning.programs.find(item => item.loId === program.loId)
  catalogProgram.courseIds = [started.loId]
  evidence.courseIds = [started.loId]
  program.state = started.state
  program.progressPercent = started.progressPercent
  return { context, catalogProgram, started }
}

function schemaDescribesValue (schema, field, value) {
  const expression = new RegExp(`\\b${field}\\??:\\s*([^,}\\n]+)`, 'g')
  const specifications = [...schema.matchAll(expression)].map(match => match[1])
  return specifications.some(specification => {
    if (value === null) return /\bnull\b/.test(specification)
    if (Array.isArray(value)) return specification.includes('[]')
    if (typeof value === 'string') return /\bstring\b/.test(specification) || specification.includes(JSON.stringify(value))
    return new RegExp(`\\b${typeof value}\\b`).test(specification)
  })
}

function candidateSchemaMismatches (payload, prompt) {
  return payload.blockDescriptors.flatMap(({ name, candidateSource }) => {
    const blockSection = prompt.split(`### ${name}\n`)[1]
    const schema = blockSection.split('**Candidate data schema:**\n')[1].split('**Backend-rendered shape:**')[0]
    return payload.candidates[candidateSource].flatMap(item => Object.entries(item)
      .filter(([field, value]) => !schemaDescribesValue(schema, field, value))
      .map(([field]) => `${name}.${field}`))
  })
}

function provider () {
  const requests = []
  return {
    requests,
    createClient: () => ({
      generateContent: async request => {
        requests.push(request)
        const input = JSON.parse(request.contents[0].parts[0].text)
        const recommendation = input.candidates.discovery[4]
        const started = input.candidates.started
        return modelOutput([
            {
              block: 'recommended-learnings',
              items: [recommendation.ref]
            },
            {
              block: 'continue-learning',
              items: started.map(item => item.ref)
            },
            { block: 'suggested-cohorts', items: [input.candidates.cohorts[0].ref] },
            { block: 'personalized-learning-paths', items: [input.candidates.programs[0].ref] }
          ])
      }
    })
  }
}

describe('complete block guide generation foundation', () => {
  it.each([
    ['buffered', 'delimited'],
    ['buffered', 'structured'],
    ['streamed', 'delimited'],
    ['streamed', 'structured']
  ])('sends the request-specific rendered template to the %s %s provider', async (transport, format) => {
    const roleContext = loadRoleContext('DEMO_USER_012')
    const capabilities = [
      COHORT_PRESENTATION_CAPABILITY,
      ...Object.values(ADAPTIVE_PRESENTATIONS).map(item => item.capability)
    ]
    const roleInstruction = buildGuideRequest(roleContext).roleInstruction
    const requests = []
    const output = request => {
      requests.push(request)
      const payload = JSON.parse(request.contents[0].parts[0].text)
      const token = payload.candidates.courseDiscovery[0].token
      return format === 'structured'
        ? JSON.stringify({ sections: [{ block: 'recommended-learning', tokens: [token] }] })
        : JSON.stringify({ block: 'recommended-learning', rows: [[[{ type: 'token', value: token }]]] })
    }
    const createClient = () => ({
      ...(format === 'structured' ? { guideOutputFormat: 'structured' } : {}),
      generateContent: async request => output(request),
      async * streamContent (request) { yield output(request) }
    })
    let finalEvent
    if (transport === 'buffered') {
      await generateCompleteGuideContent({ ...roleContext, capabilities }, { createClient })
    } else {
      const events = []
      for await (const event of streamCompleteGuideEvents({
        learnerId: 'DEMO_USER_012', roleContext, capabilities
      }, { provider: { createClient } })) events.push(event)
      finalEvent = events.at(-1).type
    }
    expect(finalEvent).toBe(transport === 'streamed' ? 'done' : undefined)
    expect(requests).toHaveLength(1)
    const request = requests[0]
    const payload = JSON.parse(request.contents[0].parts[0].text)
    const prompt = request.systemInstruction.parts[0].text
    expect(prompt).toBe(templateEnvironment.renderString(template, {
      roleInstruction, role: payload.role, blockDescriptors: payload.blockDescriptors,
      maxInstances: payload.maxInstances, mode: format, knownDeliveryFormats: KNOWN_DELIVERY_FORMATS,
      responseSchema: request.generationConfig.responseSchema
    }))
    expect(prompt).toContain(`The normalized learner persona is ${payload.role}.`)
    expect(payload.blockDescriptors.filter(descriptor =>
      !prompt.includes(`### ${descriptor.name}\nCandidate source: ${descriptor.candidateSource}.`))).toEqual([])
    expect(payload.blockDescriptors.filter(descriptor =>
      !/^\{\{candidate:.+\}\}$/.test(payload.candidates[descriptor.candidateSource][0]?.token))).toEqual([])
    expect(payload.blockDescriptors.filter(descriptor => descriptor.presentationOptions &&
      !prompt.includes(JSON.stringify(descriptor.presentationOptions)))).toEqual([])
    expect(prompt).not.toContain('### learning-spotlight')
    expect(prompt).not.toContain('milestone-roadmap')
    expect(prompt).toContain(format === 'structured'
      ? JSON.stringify(request.generationConfig.responseSchema) : '## Section-delimited response')
    expect(prompt).toContain(format === 'structured' ? '## Structured response' : '## Section-delimited response')
    expect(prompt).not.toContain(format === 'structured' ? '## Section-delimited response' : '## Structured response')
  })

  it('renders only the supplied block descriptors and their negotiated presentation options', () => {
    const blockDescriptors = Object.entries(GUIDE_BLOCKS).map(([name, descriptor]) => ({
      name, ...descriptor,
      ...(ADAPTIVE_PRESENTATIONS[name]
        ? { presentationOptions: ADAPTIVE_PRESENTATIONS[name].keys.map(key => ({ key })) }
        : name === 'suggested-cohorts'
          ? { presentationOptions: ['featured-stack', 'compact-grid', 'wide-pair', 'spotlight', 'comparison-table']
              .map(key => ({ key })) }
          : {})
    }))
    const prompt = templateEnvironment.renderString(template, {
      roleInstruction: 'Use only supplied evidence.', role: 'developer', blockDescriptors,
      maxInstances: 5, mode: 'delimited', knownDeliveryFormats: KNOWN_DELIVERY_FORMATS
    })
    expect(blockDescriptors.filter(({ name, candidateSource }) =>
      !prompt.includes(`### ${name}\nCandidate source: ${candidateSource}.`))).toEqual([])
    expect(blockDescriptors.filter(({ presentationOptions }) => presentationOptions &&
      !prompt.includes(JSON.stringify(presentationOptions)))).toEqual([])
    expect(prompt).toContain('shared explicitly supplied product')
    expect(prompt).toMatch(/at\s+least\s+two distinct explicitly supplied known formats/)
    expect(prompt).toContain(KNOWN_DELIVERY_FORMATS.join(', '))
    expect(prompt).not.toContain('### learning-spotlight')
    const withoutOptions = templateEnvironment.renderString(template, {
      roleInstruction: 'Use only supplied evidence.', role: 'developer',
      blockDescriptors: [{ name: 'learning-stats', candidateSource: 'metrics' }],
      maxInstances: 5, mode: 'delimited'
    })
    expect(withoutOptions).not.toContain('### continue-learning')
    expect(withoutOptions).not.toContain('presentation options:')
    const limitedCohorts = templateEnvironment.renderString(template, {
      roleInstruction: 'Use only supplied evidence.', role: 'developer',
      blockDescriptors: [{
        name: 'suggested-cohorts',
        candidateSource: 'cohorts',
        presentationOptions: [{ key: 'spotlight', selectedCounts: [1] }]
      }],
      maxInstances: 5, mode: 'delimited'
    })
    expect(limitedCohorts).toContain('`spotlight`: one prominent cohort')
    expect(limitedCohorts).not.toContain('comparison-table')
    expect(limitedCohorts).not.toContain('featured-stack')
  })

  it.each([
    ['delimited', false], ['delimited', true], ['structured', false], ['structured', true]
  ])('renders valid %s schemas and examples for every block (adaptive=%s)', (format, adaptive) => {
    const capabilities = adaptive
      ? [COHORT_PRESENTATION_CAPABILITY, ...Object.values(ADAPTIVE_PRESENTATIONS).map(item => item.capability)]
      : []
    const context = buildGuideRequest({ ...roleWithDetailedPath().context, capabilities })
    const request = format === 'structured' ? structuredGuideRequest(context) : context.request
    const prompt = request.systemInstruction.parts[0].text
    const payload = JSON.parse(request.contents[0].parts[0].text)
    const examples = context.availableBlocks.map(name => {
      const blockSection = prompt.split(`### ${name}\n`)[1]
      const match = blockSection.match(/\*\*Example selection\*\* \(placeholder only\):\n```json\n([^\n]+)\n```/)
      const example = JSON.parse(match[1])
      const tokens = context.candidateTokensByBlock[name]
      const selected = name === 'continue-learning' ? tokens : tokens.slice(0, 1)
      const candidate = format === 'structured'
        ? { ...example, tokens: selected }
        : { ...example, rows: selected.map(value => [[{ type: 'token', value }]]) }
      const result = format === 'structured'
        ? resolveStructuredGuideResponse(JSON.stringify({ sections: [candidate] }), context)
        : resolveGuideResponse(JSON.stringify(candidate), context)
      return { name, example, selectedBlock: result.sections[0].block }
    })
    expect(context.availableBlocks).toEqual(Object.keys(GUIDE_BLOCKS))
    expect(candidateSchemaMismatches(payload, prompt)).toEqual([])
    expect(examples.map(({ selectedBlock }) => selectedBlock)).toEqual(context.availableBlocks)
    expect(examples.map(({ name, example }) => ({ name, example }))).toEqual(context.availableBlocks.map(name => ({
      name,
      example: format === 'structured'
        ? { block: name, tokens: ['{{candidate:EXAMPLE}}'] }
        : { block: name, rows: [[[{ type: 'token', value: '{{candidate:EXAMPLE}}' }]]] }
    })))
  })

  it.each(['DEMO_USER_011', 'DEMO_USER_012', 'DEMO_USER_013', 'DEMO_USER_014'])(
    'describes the actual candidate fields for %s', learnerId => {
      const context = buildGuideRequest(loadRoleContext(learnerId))
      const payload = JSON.parse(context.request.contents[0].parts[0].text)
      expect(candidateSchemaMismatches(payload, context.request.systemInstruction.parts[0].text)).toEqual([])
    }
  )

  it('describes eligible cohort recommendations and explicit comparison products', () => {
    const learnerId = 'DEMO_USER_012'
    const details = loadDetailData()
    const cohortIds = buildSuggestedCohortsData(details).items.slice(0, 2).map(item => item.id)
    const context = buildGuideRequest({
      ...loadRoleContext(learnerId), capabilities: [COHORT_PRESENTATION_CAPABILITY]
    }, {
      cohortInventory: {
        schemaVersion: 1, demoOnly: true, source: 'synthetic-cohort-activity',
        learners: [{
          learnerId, enrolledCohortIds: [], startedCohortIds: [], completedCohortIds: [],
          inventoryComplete: true
        }]
      },
      cohortPresentationMetadata: {
        schemaVersion: 1, demoOnly: true, source: 'synthetic-demo',
        productsByCohort: Object.fromEntries(cohortIds.map(id => [id, ['Synthetic product']]))
      }
    })
    const payload = JSON.parse(context.request.contents[0].parts[0].text)
    expect(payload.candidates.discovery.some(item => item.kind === 'cohort')).toBe(true)
    expect(payload.candidates.cohorts.filter(item => item.products?.length)).toHaveLength(2)
    expect(candidateSchemaMismatches(payload, context.request.systemInstruction.parts[0].text)).toEqual([])
  })

  it('documents the current selectable blocks, candidate sources, and adaptive choices', () => {
    const inventory = guide.slice(
      guide.indexOf('## Current For You runtime reference'),
      guide.indexOf('### Candidate projection and source resolution')
    )
    expect(inventory).toBeTruthy()
    expect(Object.entries(GUIDE_BLOCKS).filter(([name, descriptor]) =>
      !inventory.includes(`| \`${name}\` | \`${descriptor.candidateSource}\` |`))).toEqual([])
    expect(Object.values(ADAPTIVE_PRESENTATIONS).flatMap(spec => spec.keys)
      .filter(key => !inventory.includes(`\`${key}\``))).toEqual([])
    expect(inventory).toContain('`learning-spotlight` exists in legacy block infrastructure but is not in the')
  })

  it('parses Arco-style sections across fragmented separators and rejects truncation', () => {
    const { GuideSectionStream } = require('../actions/ai-content/section-stream')
    const first = { block: 'a', rows: [] }
    const second = { block: 'b', rows: [] }
    const parser = new GuideSectionStream()
    expect(parser.feed(`${JSON.stringify(first)}\n=`)).toEqual([])
    expect(parser.feed('==\n')).toEqual([first])
    expect(parser.feed(JSON.stringify(second))).toEqual([])
    expect(parser.finish()).toEqual(second)
    const truncated = new GuideSectionStream()
    truncated.feed(`${JSON.stringify(first)}\n===\n`)
    expect(() => truncated.finish()).toThrow('empty')
  })

  it('accepts fenced JSON without changing section validation', () => {
    const { GuideSectionStream } = require('../actions/ai-content/section-stream')
    const first = { block: 'a', rows: [] }
    const second = { block: 'b', rows: [] }
    const parser = new GuideSectionStream()
    expect(parser.feed('```js')).toEqual([])
    expect(parser.feed(`on\n${JSON.stringify(first)}\n===\n`)).toEqual([first])
    expect(parser.feed(`${JSON.stringify(second)}\n\`\`\``)).toEqual([])
    expect(parser.finish()).toEqual(second)

    const separate = new GuideSectionStream()
    expect(separate.feed(`\`\`\`json\n${JSON.stringify(first)}\n\`\`\`\n===\n`)).toEqual([first])
    separate.feed(`\`\`\`json\n${JSON.stringify(second)}\n\`\`\``)
    expect(separate.finish()).toEqual(second)

    const unclosed = new GuideSectionStream()
    unclosed.feed(`\`\`\`json\n${JSON.stringify(first)}`)
    expect(() => unclosed.finish()).toThrow('not closed')
  })

  it('reports malformed fenced JSON without exposing model text', () => {
    const { GuideSectionStream } = require('../actions/ai-content/section-stream')
    const parser = new GuideSectionStream()
    parser.feed('```json\n{"private":"not valid"\n```')
    let message
    try {
      parser.finish()
    } catch (error) {
      message = error.message
    }
    expect(message).toContain('invalid JSON (shape: code-fence, length:')
    expect(message).not.toContain('private')
    expect(message).not.toContain('not valid')
  })

  it('classifies trailing content without logging it', () => {
    const { GuideSectionStream } = require('../actions/ai-content/section-stream')
    const parser = new GuideSectionStream()
    parser.feed('```json\n{"block":"test"} private-text\n```')
    expect(() => parser.finish()).toThrow('reason: trailing-content')
  })

  it.each([
    ['DEMO_USER_011', 'business-user', 'daily product usage'],
    ['DEMO_USER_012', 'developer', 'implementation and integration'],
    ['DEMO_USER_013', 'administrator', 'configuration and operations'],
    ['DEMO_USER_014', 'business-leader', 'digital strategy and adoption']
  ])('builds a default query from the profile for %s', (learnerId, role, framing) => {
    const input = JSON.parse(buildGuideRequest(loadRoleContext(learnerId)).request.contents[0].parts[0].text)
    expect(input.role).toBe(role)
    expect(input.defaultQuery).toContain(framing)
    expect(input.defaultQuery).toContain('Recommend relevant learning')
    expect(input.defaultQuery.length).toBeLessThanOrEqual(500)
    expect(input).not.toHaveProperty('explicitUserQuery')
  })

  it.each([
    [require('../actions/ai-content/complete-guide').GuideReferenceError, 'GUIDE_INVALID_REFERENCE'],
    [require('../actions/ai-content/section-stream').GuideFormatError, 'GUIDE_INVALID_FORMAT']
  ])('marks invalid model output for a bounded page restart', async (ErrorType, code) => {
    const server = createServer({
      async * streamGuide () {
        yield { type: 'section', index: 0, block: 'personalized-hero-carousel', html: '<div></div>' }
        throw new ErrorType('Synthetic invalid output.')
      }
    })
    const log = jest.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const events = await new Promise(resolve => {
        const request = Object.assign(Readable.from([JSON.stringify({
          learnerId: 'DEMO_USER_012', query: 'Find learning', stream: true
        })]), {
          method: 'POST', url: '/api/generate',
          headers: { host: 'localhost:9081', 'content-type': 'application/json' }
        })
        const response = new EventEmitter()
        const lines = []
        response.writeHead = () => {}
        response.write = line => lines.push(JSON.parse(line))
        response.end = () => resolve(lines)
        server.emit('request', request, response)
      })
      expect(events.at(-1)).toMatchObject({ type: 'error', code })
    } finally {
      log.mockRestore()
      server.removeAllListeners()
    }
  })

  it('retains explicit user queries separately from profile-derived instructions', () => {
    const input = JSON.parse(buildGuideRequest({
      ...loadRoleContext('DEMO_USER_012'), query: 'Learn about AEM'
    }).request.contents[0].parts[0].text)
    expect(input.explicitUserQuery).toBe('Learn about AEM')
    expect(input.roleQuery).toContain('implementation and integration')
    expect(input).not.toHaveProperty('defaultQuery')
  })

  it('passes validated browser-observed context as context, not enrollment', () => {
    const history = {
      schemaVersion: 1,
      pages: [{
        path: '/learning-blocks', pageType: 'learning-blocks-preview',
        title: 'New learning blocks', visitedAt: new Date().toISOString(), source: 'browser-observed'
      }]
    }
    const input = JSON.parse(buildGuideRequest({
      ...loadRoleContext('DEMO_USER_012'), query: 'Find learning', context: history
    }).request.contents[0].parts[0].text)
    expect(input.explicitUserQuery).toBe('Find learning')
    expect(input.recentPages).toEqual([expect.objectContaining({
      pageType: 'learning-blocks-preview', source: 'browser-observed'
    })])
    expect(() => buildGuideRequest({
      ...loadRoleContext('DEMO_USER_012'), context: { schemaVersion: 1, pages: [{ path: '/invalid' }] }
    })).toThrow('Invalid page context')
  })

  it('uses the normalized fallback role for an unresolved profile', () => {
    const context = loadRoleContext('DEMO_USER_012')
    context.profileContext.role = 'business-user'
    context.profileContext.roleStatus = 'ambiguous'
    const input = JSON.parse(buildGuideRequest(context).request.contents[0].parts[0].text)
    expect(input.role).toBe('business-user')
    expect(input.defaultQuery).toContain('daily product usage')
  })

  it.each([
    ['DEMO_USER_011', 'business-user'],
    ['DEMO_USER_012', 'developer'],
    ['DEMO_USER_013', 'administrator'],
    ['DEMO_USER_014', 'business-leader']
  ])('sends selection guidance and synthetic %s context', async (learnerId, role) => {
    const input = loadRoleContext(learnerId)
    const fake = provider()
    const result = await generateCompleteGuideContent(input, fake)
    const request = fake.requests[0]
    const payload = JSON.parse(request.contents[0].parts[0].text)
    expect(request.systemInstruction.parts[0].text).toContain('## MANDATORY: EXL selection-only block output')
    expect(request.systemInstruction.parts[0].text).toContain('## Section-delimited response')
    expect(request.systemInstruction.parts[0].text).not.toContain('Do not return Markdown, explanations outside JSON, code fences, comments, HTML, CSS, JavaScript or `===` separators.')
    expect(request.systemInstruction.parts[0].text).not.toContain('Write only concise plain-text explanations')
    expect(payload.role).toBe(role)
    expect(payload.profileInterests).toEqual({
      interests: input.profileContext.interests,
      industryInterests: input.profileContext.industryInterests,
      learningInterests: input.profileContext.learningInterests
    })
    expect(request.generationConfig.responseMimeType).toBe('text/plain')
    expect(payload.candidates.discovery[4].token).toBe(`{{candidate:${payload.candidates.discovery[4].ref}}}`)
    expect(payload.roleQuery).toContain(input.profileContext.productPreferences[0].product)
    expect(JSON.stringify(payload)).not.toContain(learnerId)
    expect(result.sections.map(section => section.block)).toEqual([
      'recommended-learnings', 'continue-learning', 'suggested-cohorts', 'personalized-learning-paths'
    ])
    const recommended = result.sections[0].items[0]
    const started = result.sections[1].items[0]
    expect(recommended.loId).toBe(input.learnerContext.catalog.courses.find(item =>
      item.id === recommended.loId).id)
    expect(started.progressPercent).toBe(input.learnerContext.activity.enrollments
      .find(item => item.loId === started.loId).progressPercent)
  })

  it('sends only explicit profile interests without inferring missing values', () => {
    const context = loadRoleContext('DEMO_USER_012')
    context.profileContext.interests = ['Synthetic explicit interest']
    context.profileContext.industryInterests = []
    context.profileContext.learningInterests = []
    const input = JSON.parse(buildGuideRequest(context).request.contents[0].parts[0].text)
    expect(input.profileInterests).toEqual({
      interests: ['Synthetic explicit interest'], industryInterests: [], learningInterests: []
    })
  })

  it('rejects unknown, cross-block and cross-request source references', () => {
    const input = loadRoleContext('DEMO_USER_012')
    const first = buildGuideRequest(input)
    const second = buildGuideRequest(input)
    const candidate = JSON.parse(first.request.contents[0].parts[0].text).candidates.discovery[0]
    const response = value => modelOutput([{ block: 'recommended-learnings', items: [value] }])
    expect(() => resolveGuideResponse(response('unknown'), first)).toThrow()
    expect(() => resolveGuideResponse(response(JSON.parse(first.request.contents[0].parts[0].text).candidates.started[0].ref), first)).toThrow()
    expect(() => resolveGuideResponse(response(candidate.ref), second)).toThrow()
  })

  it('resolves equivalent token row nesting and exact candidate refs only', () => {
    const context = buildGuideRequest(loadRoleContext('DEMO_USER_012'))
    const candidate = JSON.parse(context.request.contents[0].parts[0].text).candidates.discovery[0]
    const item = { type: 'token', value: candidate.ref }
    const response = JSON.stringify({
      block: 'recommended-learnings',
      rows: [[[[item]]]]
    })
    expect(resolveGuideResponse(response, context).sections[0].items[0].loId).toBe(
      context.tokenMap.get(`recommended-learnings:{{candidate:${candidate.ref}}}`).loId
    )
    expect(resolveGuideResponse(JSON.stringify({
      block: 'recommended-learnings',
      rows: [['model-authored text is ignored', item]]
    }), context).sections[0].items[0].loId).toBe(
      context.tokenMap.get(`recommended-learnings:{{candidate:${candidate.ref}}}`).loId
    )
    expect(() => resolveGuideResponse(JSON.stringify({
      block: 'recommended-learnings',
      rows: [[item, item]]
    }), context)).toThrow('one candidate token')
    expect(() => resolveGuideResponse(JSON.stringify({
      block: 'recommended-learnings',
      rows: [[{ type: 'text', value: 'not-a-token' }]]
    }), context)).toThrow('one candidate token')
  })

  it('omits empty candidate blocks and rejects invented block selections', async () => {
    let sent
    const createClient = () => ({
      generateContent: async request => {
        sent = JSON.parse(request.contents[0].parts[0].text)
        const metric = sent.candidates.metrics[0]
        return modelOutput([{
            block: 'learning-stats',
            items: [metric.ref]
          }])
      }
    })
    const events = await buildCompleteGuideEvents({ learnerId: 'DEMO_USER_012', query: 'Find learning' }, {
      provider: { createClient }
    })
    expect(sent.availableBlocks).not.toContain('learning-path')
    expect(sent.blockDescriptors.some(block => block.name === 'learning-path')).toBe(false)
    expect(sent.candidates.paths).toEqual([])
    expect(events[1].block).toBe('learning-stats')
    expect(events[1].html).toContain(sent.candidates.metrics[0].label)

    const context = buildGuideRequest(loadRoleContext('DEMO_USER_012'))
    const invented = modelOutput([{
        block: 'learning-path',
        items: ['invented']
      }])
    expect(() => resolveGuideResponse(invented, context)).toThrow('unavailable block')
  })

  it('rejects invalid item references and invented fields', () => {
    const context = buildGuideRequest(loadRoleContext('DEMO_USER_012'))
    const [first, second] = JSON.parse(context.request.contents[0].parts[0].text).candidates.discovery
    const response = item => modelOutput([{ block: 'recommended-learnings', items: [item] }])
    expect(() => resolveGuideResponse(response({ ref: first.ref, progress: 100 }), context)).toThrow()
    expect(() => resolveGuideResponse(response('<img src=x>'), context)).toThrow()
    expect(() => resolveGuideResponse(response(second.ref), context)).not.toThrow()
  })

  it.each([
    [{ sections: [] }, 'unsupported fields'],
    [{ block: 'personalized-hero-carousel', rows: [] }, 'unavailable block'],
    [{ block: 'recommended-learnings' }, 'rows must be an array'],
    [{ block: 'recommended-learnings', rows: [] }, 'rows must not be empty']
  ])('reports safe diagnostics for malformed section structures', (section, message) => {
    const context = buildGuideRequest(loadRoleContext('DEMO_USER_012'))
    expect(() => resolveGuideResponse(JSON.stringify(section), context)).toThrow(message)
  })

  it('rejects model-authored headings and explanations', () => {
    const context = buildGuideRequest(loadRoleContext('DEMO_USER_012'))
    const response = item => JSON.stringify({ block: 'recommended-learning', rows: [[[item]]] })
    expect(() => resolveGuideResponse(response({ type: 'h2', text: 'Heading' }), context)).toThrow('one candidate token')
    expect(() => resolveGuideResponse(response({ type: 'p', text: 'Explanation' }), context)).toThrow('one candidate token')
  })

  it('lets the model select and order different source-backed blocks and rows', async () => {
      let input
      const make = async blocks => {
        const createClient = () => ({
          generateContent: async request => {
            input = JSON.parse(request.contents[0].parts[0].text)
            return modelOutput(blocks(input))
          }
        })

        return buildCompleteGuideEvents({ learnerId: 'DEMO_USER_012', query: 'Find learning' }, {
          provider: { createClient }
        })
      }
      const result = await make(data => {
        const metric = data.candidates.metrics.find(value => value.metric === 'completed-courses')
        return [
          { block: 'skills-development', items: [data.candidates.skills[0].ref] },
          { block: 'learning-stats', items: [metric.ref] },
          { block: 'explore-categories', items: [data.candidates.categories[1].ref] },
          { block: 'recommended-learning', items: [data.candidates.discovery[3].ref] },
          { block: 'achievements', items: [data.candidates.achievements[0].ref] }
        ]
      })
      expect(input.requiredBlocks).toEqual(['personalized-hero-carousel'])
      expect(result.slice(1, -1).map(event => event.block)).toEqual([
        'skills-development', 'learning-stats', 'explore-categories', 'recommended-learning', 'achievements'
      ])
      expect(result[1].html).toContain(input.candidates.skills[0].skill)
      expect(result[2].html).toContain(String(input.candidates.metrics.find(item => item.metric === 'completed-courses').value))
      expect(result[3].html).toContain(input.candidates.categories[1].category)
      expect(result[4].html).toContain(input.candidates.discovery[3].title)
      expect(result[5].html).toContain(input.candidates.achievements[0].title)
      expect(result[1].html).toContain('Skills development')
      expect(result[1]).not.toHaveProperty('editorial')

      const collections = await make(data => [
        { block: 'personalized-learning-paths', items: [data.candidates.programs[0].ref] },
        { block: 'suggested-cohorts', items: [data.candidates.cohorts[2].ref] }
      ])
      expect(collections.slice(1, -1).map(event => event.block)).toEqual(['personalized-learning-paths', 'suggested-cohorts'])
      expect(collections[1].html).toContain(input.candidates.programs[0].title)
      expect(collections[2].html).toContain(input.candidates.cohorts[2].title)
      expect(collections[2].html).not.toContain(input.candidates.cohorts[0].title)
    })

  it('only offers a detailed learning path with complete explicit membership and preserves its order', async () => {
    const { context, catalogProgram, started } = roleWithDetailedPath()
    const createClient = () => ({
      generateContent: async request => {
        const input = JSON.parse(request.contents[0].parts[0].text)
        const ref = input.candidates.paths[0].ref
        return modelOutput([{
            block: 'learning-path',
            items: [ref]
          }])
      }
    })
    const events = await buildCompleteGuideEvents({ learnerId: 'DEMO_USER_012', query: 'Find learning' }, {
      loadRoleContext: () => context, provider: { createClient }
    })
    expect(events[1].block).toBe('learning-path')
    expect(events[1].html.indexOf(catalogProgram.title)).toBeLessThan(events[1].html.indexOf(started.catalogItem.title))
    expect(events[1].html).toContain(String(started.progressPercent))
  })

  it.each([
    ['DEMO_USER_011', 'business-user'],
    ['DEMO_USER_012', 'developer'],
    ['DEMO_USER_013', 'administrator'],
    ['DEMO_USER_014', 'business-leader']
  ])('renders synthetic %s source data into Arco-style events', async (learnerId, role) => {
    const fake = provider()
    const events = await buildCompleteGuideEvents({ learnerId, query: 'Find relevant learning' }, { provider: fake })
    expect(events.map(event => event.type)).toEqual(['section', 'section', 'section', 'section', 'section', 'done'])
    expect(events.map(event => event.index).slice(0, -1)).toEqual([0, 1, 2, 3, 4])
    expect(events[1].block).toBe('recommended-learnings')
    expect(events[1].html).toContain('Recommended Learnings')
    for (const [block, notice] of [
      ['recommended-learnings', 'Catalog suggestions based on available profile or browsing signals; not enrollments.'],
      ['suggested-cohorts', 'Catalog suggestions, not learner enrollments.'],
      ['personalized-learning-paths', 'Existing program enrollments; not live ALM or separately authored custom learning paths.']
    ]) {
      expect(events.find(event => event.block === block).html).toContain(`<p>${notice}</p>`)
    }
    expect(events[1]).not.toHaveProperty('editorial')
    const sent = JSON.parse(fake.requests[0].contents[0].parts[0].text)
    expect(events[1].html).toContain(sent.candidates.discovery[4].title)
    expect(events[2].html).toContain(String(sent.candidates.started[0].progressPercent))
    expect(events[5]).toMatchObject({ type: 'done', role, demoOnly: true })
  })

  it('preserves recorded delivery formats in selected recommendations', async () => {
    const roleContext = loadRoleContext('DEMO_USER_012')
    const formats = ['VILT', 'On-Demand']
    const provider = {
      createClient: () => ({
        generateContent: async request => {
          const candidates = JSON.parse(request.contents[0].parts[0].text).candidates.discovery
          const selected = formats.map(format => {
            const course = roleContext.learnerContext.catalog.courses.find(item =>
              item.deliveryFormat === format &&
              candidates.some(candidate => candidate.title === item.title))
            return candidates.find(candidate => candidate.title === course.title).token
          })
          return JSON.stringify({ block: 'recommended-learnings', rows: selected.map(value => [[{ type: 'token', value }]]) })
        }
      })
    }
    const events = await buildCompleteGuideEvents({ learnerId: 'DEMO_USER_012', query: 'Find learning' }, { provider })
    const html = events.find(event => event.block === 'recommended-learnings').html
    for (const format of formats) expect(html).toContain(`<strong>Learning format:</strong> ${format}`)
  })

  it.each([
    'DEMO_USER_011',
    'DEMO_USER_012',
    'DEMO_USER_013',
    'DEMO_USER_014'
  ])('projects complete guide evidence for persona %s', learnerId => {
    const context = loadRoleContext(learnerId)
    const guide = buildGuideRequest(context)
    const payload = JSON.parse(guide.request.contents[0].parts[0].text)
    expect(payload.requiredBlocks).toEqual(['personalized-hero-carousel'])
    expect(payload.profileSkills).toEqual(context.profileContext.skills)
    expect(payload.productPreferences).toEqual(context.profileContext.productPreferences)
    expect(payload.learnerActivity).toEqual({
      enrolled: context.learnerContext.summary.overall.enrolled,
      started: context.learnerContext.summary.overall.started,
      completed: context.learnerContext.summary.overall.completed
    })
    expect(payload.availableBlocks).not.toContain('personalized-hero-carousel')
    expect(payload.availableBlocks).toContain('suggested-cohorts')
    expect(payload.candidates.cohorts.length).toBeGreaterThan(0)
  })

  it('resolves an administrator provider selection in order from request-local cohort tokens', async () => {
    let payload
    const events = await buildCompleteGuideEvents({
      learnerId: 'DEMO_USER_013',
      capabilities: [COHORT_PRESENTATION_CAPABILITY]
    }, {
      provider: {
        createClient: () => ({
          generateContent: async request => {
            payload = JSON.parse(request.contents[0].parts[0].text)
            return adaptiveModelOutput([{
              block: 'suggested-cohorts',
              items: [payload.candidates.cohorts[3].ref, payload.candidates.cohorts[0].ref],
              presentation: 'wide-pair'
            }])
          }
        })
      }
    })
    const context = loadRoleContext('DEMO_USER_013')
    const snapshot = events.find(event => event.type === 'cohort-candidates')
    const section = events.find(event => event.type === 'section' && event.block === 'suggested-cohorts')
    expect(payload.role).toBe('administrator')
    expect(payload.profileInterests).toEqual({
      interests: context.profileContext.interests,
      industryInterests: context.profileContext.industryInterests,
      learningInterests: context.profileContext.learningInterests
    })
    expect(payload.profileSkills).toEqual(context.profileContext.skills)
    expect(payload.productPreferences).toEqual(context.profileContext.productPreferences)
    expect(payload.learnerActivity).toEqual({
      enrolled: context.learnerContext.summary.overall.enrolled,
      started: context.learnerContext.summary.overall.started,
      completed: context.learnerContext.summary.overall.completed
    })
    expect(payload.blockDescriptors.some(item => item.name === 'suggested-cohorts')).toBe(true)
    expect(snapshot.items).toHaveLength(payload.candidates.cohorts.length)
    expect(section.cohortPresentation).toEqual({
      block: 'suggested-cohorts',
      version: 1,
      presentation: 'wide-pair',
      selectedCohortIds: [snapshot.items[3].id, snapshot.items[0].id]
    })
    expect(JSON.stringify(payload)).not.toContain(snapshot.items[0].id)
    expect(snapshot.items.every(item => Object.keys(item).sort().join(',') ===
      'category,description,duration,id,status,title')).toBe(true)
  })

  it.each([
    ['DEMO_USER_011', 'business-user', 'omit'],
    ['DEMO_USER_012', 'developer', 'spotlight'],
    ['DEMO_USER_013', 'administrator', 'omit'],
    ['DEMO_USER_014', 'business-leader', 'wide-pair']
  ])('accepts deterministic provider-selected compositions for persona %s', async (learnerId, role, cohortMode) => {
    const requests = []
    const provider = {
      createClient: () => ({
        generateContent: async request => {
          requests.push(request)
          const data = JSON.parse(request.contents[0].parts[0].text)
          const sections = data.availableBlocks.includes('recommended-learnings')
            ? [{ block: 'recommended-learnings', items: [data.candidates.discovery[0].ref] }]
            : []
          if (cohortMode === 'spotlight') {
            sections.unshift({
              block: 'suggested-cohorts',
              items: [data.candidates.cohorts[0].ref],
              presentation: 'spotlight'
            })
          } else if (cohortMode === 'wide-pair') {
            sections.push({
              block: 'suggested-cohorts',
              items: data.candidates.cohorts.slice(0, 2).map(item => item.ref),
              presentation: 'wide-pair'
            })
          }
          if (data.availableBlocks.includes('personalized-learning-paths')) {
            sections.push({
              block: 'personalized-learning-paths',
              items: [data.candidates.programs[0].ref]
            })
          }
          return adaptiveModelOutput(sections)
        }
      })
    }
    const events = await buildCompleteGuideEvents({
      learnerId,
      capabilities: [COHORT_PRESENTATION_CAPABILITY],
      query: 'Find relevant learning'
    }, { provider })
    expect(events.some(event => event.block === 'personalized-hero-carousel')).toBe(true)
    expect(events.at(-1)).toMatchObject({ type: 'done', role, demoOnly: true })
    const sent = JSON.parse(requests[0].contents[0].parts[0].text)
    expect(sent.requiredBlocks).toEqual(['personalized-hero-carousel'])
    expect(sent.profileSkills).toEqual(loadRoleContext(learnerId).profileContext.skills)
    expect(events.filter(event => event.type === 'section'
      && event.block === 'suggested-cohorts')).toHaveLength(
      cohortMode === 'omit' ? 0 : 1
    )
    if (cohortMode === 'spotlight') {
      expect(events.find(event => event.type === 'section'
        && event.block === 'suggested-cohorts').cohortPresentation)
        .toMatchObject({ presentation: 'spotlight' })
    }
    if (cohortMode === 'wide-pair') {
      expect(events.find(event => event.type === 'section'
        && event.block === 'suggested-cohorts').cohortPresentation)
        .toMatchObject({ presentation: 'wide-pair' })
    }
  })

  it('serves complete-guide events as buffered NDJSON without changing the existing endpoint', async () => {
    const fake = provider()
    const server = createServer({
      generateGuide: input => buildCompleteGuideEvents(input, { provider: fake })
    })
    const dispatch = body => new Promise(resolve => {
      const request = Object.assign(Readable.from([JSON.stringify(body)]), {
        method: 'POST', url: '/api/generate',
        headers: { host: 'localhost:9081', 'content-type': 'application/json' }
      })
      let status
      let headers
      server.emit('request', request, {
        writeHead: (code, value) => { status = code; headers = value },
        end: value => resolve({ status, headers, body: value })
      })
    })
    try {
      const response = await dispatch({ learnerId: 'DEMO_USER_012', query: 'Find learning' })
      expect(response.status).toBe(200)
      expect(response.headers['Content-Type']).toContain('application/x-ndjson')
      const events = response.body.trim().split('\n').map(line => JSON.parse(line))
      expect(events[0]).toMatchObject({ type: 'section', index: 0, block: 'personalized-hero-carousel' })
      expect(events.at(-1)).toMatchObject({ type: 'done', role: 'developer' })
      expect(JSON.parse(fake.requests[0].contents[0].parts[0].text).explicitUserQuery).toBe('Find learning')
      const noQuery = await dispatch({ learnerId: 'DEMO_USER_012' })
      expect(noQuery.status).toBe(200)
      expect(JSON.parse(fake.requests[1].contents[0].parts[0].text).defaultQuery).toContain('implementation and integration')
      const { profileContext } = loadRoleContext('DEMO_USER_012')
      const profile = {
        role: profileContext.role, interests: profileContext.interests,
        industryInterests: profileContext.industryInterests, learningInterests: profileContext.learningInterests
      }
      const withProfile = await dispatch({ learnerId: 'DEMO_USER_012', profile })
      expect(withProfile.status).toBe(200)
      const sent = JSON.parse(fake.requests[2].contents[0].parts[0].text)
      expect(sent.role).toBe(profile.role)
      expect(sent.profileInterests).toEqual({
        interests: profile.interests, industryInterests: profile.industryInterests, learningInterests: profile.learningInterests
      })
      const requiredSections = [
        'suggested-cohorts', 'continue-learning', 'recommended-learnings', 'personalized-learning-paths'
      ]
      const withRequiredSections = await dispatch({ learnerId: 'DEMO_USER_012', requiredSections })
      expect(withRequiredSections.status).toBe(200)
      expect(JSON.parse(fake.requests[3].contents[0].parts[0].text).requiredSections).toEqual(requiredSections)
      expect((await dispatch({ learnerId: 'DEMO_USER_012', requiredSections: ['achievements'] })).status).toBe(400)
      const mismatch = await dispatch({ learnerId: 'DEMO_USER_012', profile: { ...profile, role: 'administrator' } })
      expect(mismatch.status).toBe(400)
      expect(JSON.parse(mismatch.body).code).toBe('SYNTHETIC_PROFILE_MISMATCH')
      expect((await dispatch({
        learnerId: 'DEMO_USER_012', profile: { ...profile, interests: ['invented'] }
      })).status).toBe(400)
      expect((await dispatch({
        learnerId: 'DEMO_USER_012', profile: { ...profile, extra: 'unexpected' }
      })).status).toBe(400)
      expect((await dispatch({ learnerId: 'DEMO_USER_012', query: '' })).status).toBe(400)
      expect((await dispatch({ learnerId: 'DEMO_USER_012', query: null })).status).toBe(400)
      const invalid = await dispatch({ learnerId: 'DEMO_USER_001', query: 'Find learning' })
      expect(invalid.status).toBe(400)
      const unsupported = await dispatch({
        learnerId: 'DEMO_USER_012', query: 'Find learning', context: { browsingHistory: [] }
      })
      expect(unsupported.status).toBe(400)
      expect(fake.requests).toHaveLength(4)
    } finally {
      server.removeAllListeners()
    }
  })

  it('derives the role query and passes browser context for a streamed request', async () => {
    const fake = provider()
    const { profileContext } = loadRoleContext('DEMO_USER_012')
    const server = createServer({
      streamGuide: input => streamCompleteGuideEvents(input, {
        provider: {
          createClient: () => ({
            async * streamContent (request) {
              yield `\`\`\`json\n${await fake.createClient().generateContent(request)}\n\`\`\``
            }
          })
        }
      })
    })
    try {
      const events = await new Promise(resolve => {
        const request = Object.assign(Readable.from([JSON.stringify({
          learnerId: 'DEMO_USER_012', stream: true,
          profile: {
            role: profileContext.role, interests: profileContext.interests,
            industryInterests: profileContext.industryInterests, learningInterests: profileContext.learningInterests
          },
          context: {
            schemaVersion: 1,
            pages: [{
              path: '/learning-blocks', pageType: 'learning-blocks-preview',
              title: 'New learning blocks', visitedAt: new Date().toISOString(), source: 'browser-observed'
            }]
          }
        })]), {
          method: 'POST', url: '/api/generate',
          headers: { host: 'localhost:9081', 'content-type': 'application/json' }
        })
        const response = new EventEmitter()
        const lines = []
        response.writeHead = () => {}
        response.write = line => lines.push(JSON.parse(line))
        response.end = () => resolve(lines)
        server.emit('request', request, response)
      })
      expect(events.at(-1)).toMatchObject({ type: 'done', role: 'developer' })
      const input = JSON.parse(fake.requests[0].contents[0].parts[0].text)
      expect(input.defaultQuery).toContain('implementation and integration')
      expect(input.profileInterests.interests).toEqual(profileContext.interests)
      expect(input.recentPages).toEqual([expect.objectContaining({ source: 'browser-observed' })])
      expect(input).not.toHaveProperty('explicitUserQuery')
    } finally {
      server.removeAllListeners()
    }
  })

  it('retains only completed server-generated compositions per preview session and learner', async () => {
    let calls = 0
    const server = createServer({
      async * streamGuide ({ learnerId }) {
        calls++
        yield { type: 'section', index: 0, block: 'personalized-hero-carousel', html: '<div></div>' }
        yield { type: 'section', index: 1, block: 'learning-stats', html: `<div>${learnerId}-${calls}</div>` }
        yield { type: 'done', role: 'developer', demoOnly: true }
      }
    })
    const dispatch = (learnerId, previewSession) => new Promise(resolve => {
      const { profileContext } = loadRoleContext(learnerId)
      const profile = Object.fromEntries(
        ['role', 'interests', 'industryInterests', 'learningInterests'].map(key => [key, profileContext[key]])
      )
      const request = Object.assign(Readable.from([JSON.stringify({ learnerId, profile, stream: true, previewSession })]), {
        method: 'POST', url: '/api/generate',
        headers: { host: 'localhost:9081', 'content-type': 'application/json' }
      })
      const response = new EventEmitter()
      const lines = []
      response.writeHead = () => {}
      response.write = line => { lines.push(JSON.parse(line)); return true }
      response.end = () => resolve(lines)
      server.emit('request', request, response)
    })
    try {
      const session = 'a0000000-0000-4000-8000-000000000001'
      const first = await dispatch('DEMO_USER_012', session)
      expect(await dispatch('DEMO_USER_012', session)).toEqual(first)
      expect(calls).toBe(1)
      const otherLearner = await dispatch('DEMO_USER_011', session)
      expect(otherLearner).not.toEqual(first)
      expect(await dispatch('DEMO_USER_011', session)).toEqual(otherLearner)
      expect(await dispatch('DEMO_USER_012', 'a0000000-0000-4000-8000-000000000002')).not.toEqual(first)
      expect(calls).toBe(3)
    } finally {
      server.removeAllListeners()
    }
  })

  it('does not retain an incomplete preview composition', async () => {
    let calls = 0
    const server = createServer({
      async * streamGuide () {
        calls++
        yield { type: 'section', index: 0, block: 'personalized-hero-carousel', html: '<div></div>' }
        if (calls === 1) throw new Error('Synthetic failure')
        yield { type: 'section', index: 1, block: 'learning-stats', html: '<div></div>' }
        yield { type: 'done', role: 'developer', demoOnly: true }
      }
    })
    const { profileContext } = loadRoleContext('DEMO_USER_012')
    const profile = Object.fromEntries(
      ['role', 'interests', 'industryInterests', 'learningInterests'].map(key => [key, profileContext[key]])
    )
    const dispatch = () => new Promise(resolve => {
      const request = Object.assign(Readable.from([JSON.stringify({
        learnerId: 'DEMO_USER_012', profile, stream: true, previewSession: 'a0000000-0000-4000-8000-000000000001'
      })]), {
        method: 'POST', url: '/api/generate',
        headers: { host: 'localhost:9081', 'content-type': 'application/json' }
      })
      const response = new EventEmitter()
      const lines = []
      response.writeHead = () => {}
      response.write = line => { lines.push(JSON.parse(line)); return true }
      response.end = () => resolve(lines)
      server.emit('request', request, response)
    })
    try {
      expect((await dispatch()).at(-1).type).toBe('error')
      expect((await dispatch()).at(-1).type).toBe('done')
      expect((await dispatch()).at(-1).type).toBe('done')
      expect(calls).toBe(2)
    } finally {
      server.removeAllListeners()
    }
  })

  it('returns the same retained composition when preview requests overlap', async () => {
    let calls = 0
    let release
    const firstWaiting = new Promise(resolve => { release = resolve })
    const server = createServer({
      async * streamGuide () {
        const call = ++calls
        if (call === 1) await firstWaiting
        yield { type: 'section', index: 0, block: 'personalized-hero-carousel', html: '<div></div>' }
        yield { type: 'section', index: 1, block: 'learning-stats', html: `<div>${call}</div>` }
        yield { type: 'done', role: 'developer', demoOnly: true }
      }
    })
    const { profileContext } = loadRoleContext('DEMO_USER_012')
    const profile = Object.fromEntries(
      ['role', 'interests', 'industryInterests', 'learningInterests'].map(key => [key, profileContext[key]])
    )
    const dispatch = () => new Promise(resolve => {
      const request = Object.assign(Readable.from([JSON.stringify({
        learnerId: 'DEMO_USER_012', profile, stream: true, previewSession: 'a0000000-0000-4000-8000-000000000001'
      })]), {
        method: 'POST', url: '/api/generate',
        headers: { host: 'localhost:9081', 'content-type': 'application/json' }
      })
      const response = new EventEmitter()
      const lines = []
      response.writeHead = () => {}
      response.write = line => { lines.push(JSON.parse(line)); return true }
      response.end = () => resolve(lines)
      server.emit('request', request, response)
    })
    try {
      const first = dispatch()
      await new Promise(resolve => setImmediate(resolve))
      const second = await dispatch()
      release()
      expect(await first).toEqual(second)
      expect(await dispatch()).toEqual(second)
      expect(calls).toBe(2)
    } finally {
      release()
      server.removeAllListeners()
    }
  })

  it('rejects a Continue Learning section that drops started activity', async () => {
    const fake = provider()
    const createClient = () => {
      const client = fake.createClient()
      return {
        generateContent: async request => {
          const output = (await client.generateContent(request)).split('\n===\n').map(text => JSON.parse(text))
          output.find(section => section.block === 'continue-learning').rows.pop()
          return output.map(section => JSON.stringify(section)).join('\n===\n')
        }
      }
    }
    await expect(buildCompleteGuideEvents({ learnerId: 'DEMO_USER_012', query: 'Find learning' }, {
      provider: { createClient }
    })).rejects.toThrow('retain every started course')
  })

  it('rejects empty or repeated item selections instead of silently changing them', async () => {
    const makeClient = select => () => ({
      generateContent: async request => {
        const input = JSON.parse(request.contents[0].parts[0].text)
        return modelOutput([{ block: 'recommended-learnings', items: select(input.candidates.discovery[0].ref) }])
      }
    })
    await expect(buildCompleteGuideEvents({ learnerId: 'DEMO_USER_012', query: 'Find learning' }, {
      provider: { createClient: makeClient(() => []) }
    })).rejects.toThrow('rows must not be empty')
    await expect(buildCompleteGuideEvents({ learnerId: 'DEMO_USER_012', query: 'Find learning' }, {
      provider: { createClient: makeClient(ref => [ref, ref]) }
    })).rejects.toThrow('duplicate guide item')
  })

  it('returns a JSON error instead of partial NDJSON when guide rendering fails', async () => {
    const { EdsPlanValidationError } = require('../actions/eds-block-planner/validation')
    const server = createServer({
      generateGuide: async () => { throw new EdsPlanValidationError('Internal detail') }
    })
    const result = await new Promise(resolve => {
      const request = Object.assign(Readable.from([JSON.stringify({
        learnerId: 'DEMO_USER_012', query: 'Find learning'
      })]), {
        method: 'POST', url: '/api/generate',
        headers: { host: 'localhost:9081', 'content-type': 'application/json' }
      })
      let status
      let headers
      server.emit('request', request, {
        writeHead: (code, value) => { status = code; headers = value },
        end: body => resolve({ status, headers, body })
      })
    })
    server.removeAllListeners()
    expect(result.status).toBe(502)
    expect(result.headers['Content-Type']).toContain('application/json')
    expect(JSON.parse(result.body).error).not.toContain('Internal detail')
  })

  it('emits a resolved section before the provider finishes generating the page', async () => {
    const fake = provider()
    let release
    const gate = new Promise(resolve => { release = resolve })
    const createClient = () => ({
      async * streamContent (request) {
        const text = await fake.createClient().generateContent(request)
        const end = text.indexOf('\n===\n') + '\n===\n'.length
        yield text.slice(0, end)
        await gate
        yield text.slice(end)
      }
    })
    const iterator = streamCompleteGuideEvents({ learnerId: 'DEMO_USER_012', query: 'Find learning' }, {
      provider: { createClient }
    })
    expect((await iterator.next()).value.block).toBe('personalized-hero-carousel')
    const section = await iterator.next()
    expect(section.value.block).toBe('recommended-learnings')
    expect(section.value.html).toContain('Recommended Learnings')
    expect(section.value).not.toHaveProperty('editorial')
    release()
    const remaining = []
    for await (const event of iterator) remaining.push(event)
    expect(remaining.at(-1).type).toBe('done')
  })

  it('retries a transient provider failure after partial text but before a section', async () => {
    const { GeminiError } = require('../actions/shared/gemini')
    const fake = provider()
    let attempts = 0
    const wait = jest.fn().mockResolvedValue()
    const createClient = () => ({
      async * streamContent (request) {
        attempts++
        if (attempts === 1) {
          yield '{"block":'
          throw new GeminiError(503, 'Synthetic service unavailable')
        }
        yield await fake.createClient().generateContent(request)
      }
    })
    const events = []
    for await (const event of streamCompleteGuideEvents({ learnerId: 'DEMO_USER_012', query: 'Find learning' }, {
      provider: { createClient }, wait
    })) events.push(event)
    expect(attempts).toBe(2)
    expect(wait).toHaveBeenCalledTimes(1)
    expect(events.map(event => event.type)).toEqual(['section', 'section', 'section', 'section', 'section', 'done'])
    expect(events.filter(event => event.block === 'personalized-hero-carousel')).toHaveLength(1)
  })

  it('retries an invalid block reference before emitting AI sections', async () => {
    const fake = provider()
    const requests = []
    const wait = jest.fn().mockResolvedValue()
    const createClient = () => ({
      async * streamContent (request) {
        requests.push(request)
        const input = JSON.parse(request.contents[0].parts[0].text)
        if (requests.length === 1) {
          yield `${modelOutput([{ block: 'recommended-learnings', items: [input.candidates.started[0].ref] }])}\n===\n`
          return
        }
        yield await fake.createClient().generateContent(request)
      }
    })
    const events = []
    for await (const event of streamCompleteGuideEvents({ learnerId: 'DEMO_USER_012', query: 'Find learning' }, {
      provider: { createClient }, wait
    })) events.push(event)
    expect(requests).toHaveLength(2)
    const retryPrompt = requests[1].systemInstruction.parts[0].text
    expect(retryPrompt).toContain('previous selection used an invalid reference')
    const allowedTokens = JSON.parse(requests[1].contents[0].parts[0].text).candidates.discovery
      .map(candidate => candidate.token)
    expect(allowedTokens.every(token => retryPrompt.includes(token))).toBe(true)
    expect(events.filter(event => event.block === 'personalized-hero-carousel')).toHaveLength(1)
    expect(events.at(-1).type).toBe('done')
  })

  it('retries malformed section format before emitting AI sections', async () => {
    const fake = provider()
    const requests = []
    const createClient = () => ({
      async * streamContent (request) {
        requests.push(request)
        if (requests.length === 1) {
          yield '{"schemaVersion":1,"sections":[]}\n===\n'
          return
        }
        yield await fake.createClient().generateContent(request)
      }
    })
    const events = []
    for await (const event of streamCompleteGuideEvents({ learnerId: 'DEMO_USER_012', query: 'Find learning' }, {
      provider: { createClient }, wait: jest.fn().mockResolvedValue()
    })) events.push(event)
    expect(requests).toHaveLength(2)
    expect(requests[1].systemInstruction.parts[0].text).toContain('previous response did not follow')
    expect(events.filter(event => event.block === 'personalized-hero-carousel')).toHaveLength(1)
    expect(events.at(-1).type).toBe('done')
  })

  it.each([
    ['DEMO_USER_011', 'business-user'],
    ['DEMO_USER_012', 'developer'],
    ['DEMO_USER_013', 'administrator'],
    ['DEMO_USER_014', 'business-leader']
  ])('streams %s after retrying malformed JSON', async (learnerId, role) => {
    const fake = provider()
    let attempts = 0
    const createClient = () => ({
      async * streamContent (request) {
        attempts++
        if (attempts === 1) {
          yield '{"block":\n===\n'
          return
        }
        yield `\`\`\`json\n${await fake.createClient().generateContent(request)}\n\`\`\``
      }
    })
    const events = []
    for await (const event of streamCompleteGuideEvents({ learnerId, query: 'Find learning' }, {
      provider: { createClient }, wait: jest.fn().mockResolvedValue()
    })) events.push(event)
    expect(attempts).toBe(2)
    expect(events[0].block).toBe('personalized-hero-carousel')
    expect(events.filter(event => event.type === 'section').length).toBeGreaterThan(1)
    expect(events.at(-1)).toMatchObject({ type: 'done', role, demoOnly: true })
  })

  it('does not retry after an AI-selected section has been emitted', async () => {
    const { GeminiError } = require('../actions/shared/gemini')
    const fake = provider()
    let attempts = 0
    const wait = jest.fn().mockResolvedValue()
    const createClient = () => ({
      async * streamContent (request) {
        attempts++
        const output = await fake.createClient().generateContent(request)
        yield `${output.split('\n===\n')[0]}\n===\n`
        throw new GeminiError(503, 'Synthetic service unavailable')
      }
    })
    const events = []
    await expect(async () => {
      for await (const event of streamCompleteGuideEvents({ learnerId: 'DEMO_USER_012', query: 'Find learning' }, {
        provider: { createClient }, wait
      })) events.push(event)
    }).rejects.toThrow('Synthetic service unavailable')
    expect(attempts).toBe(1)
    expect(wait).not.toHaveBeenCalled()
    expect(events.map(event => event.block)).toEqual(['personalized-hero-carousel', 'recommended-learnings'])
  })

  it('limits retries after partial text and surfaces the provider failure', async () => {
    const { GeminiError } = require('../actions/shared/gemini')
    let attempts = 0
    const wait = jest.fn().mockResolvedValue()
    const createClient = () => ({
      async * streamContent () {
        attempts++
        yield '{"block":'
        throw new GeminiError(503, 'Synthetic service unavailable')
      }
    })
    await expect(async () => {
      for await (const event of streamCompleteGuideEvents({ learnerId: 'DEMO_USER_012', query: 'Find learning' }, {
        provider: { createClient }, wait
      })) {
        expect(event.block).toBe('personalized-hero-carousel')
      }
    }).rejects.toThrow('Synthetic service unavailable')
    expect(attempts).toBe(3)
    expect(wait).toHaveBeenCalledTimes(2)
  })

  it('does not add retries when the provider fails before yielding text', async () => {
    const { GeminiError } = require('../actions/shared/gemini')
    let attempts = 0
    const wait = jest.fn().mockResolvedValue()
    const createClient = () => ({
      // Simulate a stream that fails before its first chunk.
      // eslint-disable-next-line require-yield
      async * streamContent () {
        attempts++
        throw new GeminiError(503, 'Synthetic service unavailable')
      }
    })
    await expect(async () => {
      for await (const event of streamCompleteGuideEvents({ learnerId: 'DEMO_USER_012', query: 'Find learning' }, {
        provider: { createClient }, wait
      })) {
        expect(event.block).toBe('personalized-hero-carousel')
      }
    }).rejects.toThrow('Synthetic service unavailable')
    expect(attempts).toBe(1)
    expect(wait).not.toHaveBeenCalled()
  })

  it('aborts a pending retry when the request is cancelled', async () => {
    const { GeminiError } = require('../actions/shared/gemini')
    const controller = new AbortController()
    let attempts = 0
    const createClient = () => ({
      async * streamContent () {
        attempts++
        yield '{"block":'
        setImmediate(() => controller.abort())
        throw new GeminiError(503, 'Synthetic service unavailable')
      }
    })
    await expect(async () => {
      for await (const event of streamCompleteGuideEvents({
        learnerId: 'DEMO_USER_012', query: 'Find learning', signal: controller.signal
      }, { provider: { createClient } })) {
        expect(event.block).toBe('personalized-hero-carousel')
      }
    }).rejects.toMatchObject({ name: 'AbortError' })
    expect(attempts).toBe(1)
  })

  it('streams a model-selected skills section without collection defaults', async () => {
    let release
    const gate = new Promise(resolve => { release = resolve })
    const createClient = () => ({
      async * streamContent (request) {
        const input = JSON.parse(request.contents[0].parts[0].text)
        const ref = input.candidates.skills[0].ref
        const section = modelOutput([{ block: 'skills-development', items: [ref] }])
        yield `${section}\n===\n`
        await gate
        const metric = input.candidates.metrics[0].ref
        yield modelOutput([{ block: 'learning-stats', items: [metric] }])
      }
    })
    const iterator = streamCompleteGuideEvents({ learnerId: 'DEMO_USER_012', query: 'Find learning' }, {
      provider: { createClient }
    })
    expect((await iterator.next()).value.block).toBe('personalized-hero-carousel')
    expect((await iterator.next()).value.block).toBe('skills-development')
    release()
    expect((await iterator.next()).value.block).toBe('learning-stats')
    expect((await iterator.next()).value.type).toBe('done')
  })

  it('rejects malformed trailing sections after a valid streamed section', async () => {
    const fake = provider()
    const createClient = () => ({
      async * streamContent (request) {
        const output = await fake.createClient().generateContent(request)
        yield `${output.split('\n===\n')[0]}\n===\n{"block":`
      }
    })
    const events = []
    await expect(async () => {
      for await (const event of streamCompleteGuideEvents({ learnerId: 'DEMO_USER_012', query: 'Find learning' }, {
        provider: { createClient }
      })) events.push(event)
    }).rejects.toThrow('invalid JSON')
    expect(events.some(event => event.type === 'section')).toBe(true)
    expect(events.some(event => event.type === 'done')).toBe(false)
  })

  it('sends an error event and logs a safe diagnostic after a partial streamed response fails', async () => {
    const { GeminiError } = require('../actions/shared/gemini')
    const server = createServer({
      async * streamGuide () {
        yield { type: 'section', index: 0, block: 'personalized-hero-carousel', html: '<div></div>' }
        throw new GeminiError(502, 'Gemini streaming failed (HTTP 429).')
      }
    })
    const log = jest.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const result = await new Promise(resolve => {
        const request = Object.assign(Readable.from([JSON.stringify({
          learnerId: 'DEMO_USER_012', query: 'Find learning', stream: true
        })]), {
          method: 'POST', url: '/api/generate',
          headers: { host: 'localhost:9081', 'content-type': 'application/json' }
        })
        const response = new EventEmitter()
        const lines = []
        response.writeHead = (status, headers) => { response.status = status; response.headers = headers }
        response.write = line => lines.push(line)
        response.end = () => resolve({ status: response.status, headers: response.headers, lines })
        server.emit('request', request, response)
      })
      expect(result.status).toBe(200)
      expect(result.headers['Content-Type']).toContain('application/x-ndjson')
      expect(result.lines.map(line => JSON.parse(line).type)).toEqual(['section', 'error'])
      expect(log).toHaveBeenCalledWith('[complete-guide] stream:failed: Gemini streaming failed (HTTP 429).')
      expect(result.lines[1]).not.toContain('429')
    } finally {
      log.mockRestore()
      server.removeAllListeners()
    }
  })

  it.each([
    [503, true, 'GEMINI_TEMPORARILY_UNAVAILABLE'],
    [503, false, undefined],
    [429, false, 'GEMINI_RATE_LIMITED']
  ])('reports provider status %s without exposing provider details', async (status, retryable, expectedCode) => {
    const { GeminiError } = require('../actions/shared/gemini')
    const server = createServer({
      async * streamGuide () {
        yield { type: 'section', index: 0, block: 'personalized-hero-carousel', html: '<div></div>' }
        throw new GeminiError(status, 'Synthetic failure', { retryable })
      }
    })
    const log = jest.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const lines = await new Promise(resolve => {
        const request = Object.assign(Readable.from([JSON.stringify({
          learnerId: 'DEMO_USER_012', query: 'Find learning', stream: true
        })]), {
          method: 'POST', url: '/api/generate',
          headers: { host: 'localhost:9081', 'content-type': 'application/json' }
        })

        const response = new EventEmitter()
        const events = []
        response.writeHead = () => {}
        response.write = line => events.push(JSON.parse(line))
        response.end = () => resolve(events)
        server.emit('request', request, response)
      })
      expect(lines.at(-1)).toMatchObject({ type: 'error' })
      expect(lines.at(-1).code).toBe(expectedCode)
    } finally {
      log.mockRestore()
      server.removeAllListeners()
    }
  })

  it('maps Copilot failures to provider-neutral stream codes', () => {
    const { getProviderStreamErrorCode } = require('../scripts/mock-for-you')
    const { TextGenerationError } = require('../actions/shared/text-generation-error')

    expect(getProviderStreamErrorCode(new TextGenerationError('copilot', 503, 'Auth required', {
      code: 'COPILOT_AUTH_REQUIRED'
    }))).toBe('COPILOT_AUTH_REQUIRED')
    expect(getProviderStreamErrorCode(new TextGenerationError('copilot', 429, 'Rate limited', {
      code: 'COPILOT_RATE_LIMITED'
    }))).toBe('LLM_RATE_LIMITED')
    expect(getProviderStreamErrorCode(new TextGenerationError('copilot', 503, 'Timed out', {
      code: 'COPILOT_TIMEOUT', retryable: true
    }))).toBe('LLM_TEMPORARILY_UNAVAILABLE')
  })

  it('streams Gemini SSE chunks and rejects an incomplete provider response', async () => {
    const { createGeminiClient } = require('../actions/shared/gemini')
    const makeClient = frames => createGeminiClient({
      apiKey: 'synthetic-key', model: 'test-model',
      fetch: async () => ({
        ok: true,
        body: Readable.from(frames.map(text => Buffer.from(text)))
      })
    })
    const frame = value => `data: ${JSON.stringify(value)}\n\n`
    const first = frame({ candidates: [{ content: { parts: [{ text: 'first' }] } }] })
    const last = frame({ candidates: [{ content: { parts: [{ text: 'second' }] }, finishReason: 'STOP' }] })
    const chunks = []
    for await (const text of makeClient([first.slice(0, 7), first.slice(7) + last]).streamContent({})) chunks.push(text)
    expect(chunks).toEqual(['first', 'second'])
    await expect(async () => {
      for await (const text of makeClient([first]).streamContent({})) void text
    }).rejects.toThrow('data frames: 1, candidate frames: 1, text: true, stopped: false, prompt blocked: false')
    await expect(async () => {
      for await (const text of makeClient([frame({ promptFeedback: { blockReason: 'SAFETY' } })]).streamContent({})) void text
    }).rejects.toThrow('data frames: 1, candidate frames: 0, text: false, stopped: false, prompt blocked: true')
    await expect(async () => {
      for await (const text of makeClient([frame({ error: { code: 429, message: 'private detail' } })]).streamContent({})) void text
    }).rejects.toThrow('Gemini streaming failed (HTTP 429; stage: stream; provider status: unknown).')
  })

  it.each([
    ['Response schema is too complex: private detail', 'request too complex'],
    ['Invalid response_schema: private detail', 'schema rejected'],
    ['Another private detail', 'initial response']
  ])('reports only a safe classification of an HTTP 400 response', async (message, reason) => {
    const { createGeminiClient } = require('../actions/shared/gemini')
    const client = createGeminiClient({
      apiKey: 'synthetic-key', model: 'test-model',
      fetch: async () => ({
        ok: false, status: 400, json: async () => ({ error: { message } })
      })
    })
    let error
    try {
      for await (const text of client.streamContent({})) void text
    } catch (caught) {
      error = caught
    }
    expect(error.message).toContain(reason)
    expect(error.message).not.toContain('private detail')
  })

  it('retries temporary streaming failures only before emitting text', async () => {
    const { createGeminiClient } = require('../actions/shared/gemini')
    const frame = value => `data: ${JSON.stringify(value)}\n\n`
    const error = frame({ error: { code: 503, status: 'UNAVAILABLE', message: 'private detail' } })
    const content = frame({ candidates: [{ content: { parts: [{ text: 'page' }] }, finishReason: 'STOP' }] })
    const response = text => ({ ok: true, body: Readable.from([Buffer.from(text)]) })
    const fetch = jest.fn()
      .mockResolvedValueOnce({ ok: false, status: 503 })
      .mockResolvedValueOnce(response(error))
      .mockResolvedValueOnce(response(content))
    const wait = jest.fn().mockResolvedValue()
    const client = createGeminiClient({ apiKey: 'synthetic-key', model: 'test-model', fetch, wait })
    const chunks = []
    for await (const text of client.streamContent({})) chunks.push(text)
    expect(chunks).toEqual(['page'])
    expect(fetch).toHaveBeenCalledTimes(3)
    expect(wait).toHaveBeenCalledTimes(2)

    const partial = frame({ candidates: [{ content: { parts: [{ text: 'partial' }] } }] })
    const failingFetch = jest.fn().mockResolvedValue(response(partial + error))
    const partialClient = createGeminiClient({ apiKey: 'synthetic-key', model: 'test-model', fetch: failingFetch, wait })
    await expect(async () => {
      for await (const text of partialClient.streamContent({})) void text
    }).rejects.toMatchObject({
      retryable: true,
      message: 'Gemini streaming failed (HTTP 503; stage: stream; provider status: UNAVAILABLE). (attempts: 1; text emitted: true)'
    })
    expect(failingFetch).toHaveBeenCalledTimes(1)

    const unavailable = jest.fn().mockResolvedValue({ ok: false, status: 503 })
    const unavailableClient = createGeminiClient({ apiKey: 'synthetic-key', model: 'test-model', fetch: unavailable, wait })
    await expect(async () => {
      for await (const text of unavailableClient.streamContent({})) void text
    }).rejects.toMatchObject({
      retryable: true,
      message: 'Gemini streaming failed (HTTP 503; stage: initial response). (attempts: 3; text emitted: false)'
    })
    expect(unavailable).toHaveBeenCalledTimes(3)
  })
})
