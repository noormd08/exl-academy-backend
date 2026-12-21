const { Readable } = require('node:stream')
const { EventEmitter } = require('node:events')
const { loadRoleContext } = require('../actions/mock-profile/context')
const { loadDetailData, DetailDataError } = require('../actions/mock-detail-pages/api')
const { buildSuggestedCohortsData } = require('../actions/shared/default-blocks')
const {
  COHORT_PRESENTATION_CAPABILITY, buildGuideRequest, structuredGuideRequest,
  resolveGuideResponse, resolveStructuredGuideResponse, generateCompleteGuideContent
} = require('../actions/ai-content/complete-guide')
const { buildCompleteGuideEvents, streamCompleteGuideEvents } = require('../actions/ai-content/complete-guide-page')
const { createServer } = require('../scripts/mock-for-you')
const { TextGenerationError } = require('../actions/shared/text-generation-error')

const capabilities = [COHORT_PRESENTATION_CAPABILITY]
const role = () => loadRoleContext('DEMO_USER_012')
const input = () => ({ ...role(), capabilities })
const payload = context => JSON.parse(context.request.contents[0].parts[0].text)
const cohorts = context => payload(context).candidates.cohorts
const descriptor = context => payload(context).blockDescriptors.find(item => item.name === 'suggested-cohorts')
const eligible = () => buildSuggestedCohortsData(loadDetailData()).items

function contextFor (count = 8, products) {
  const details = loadDetailData()
  details.cohorts = new Map(eligible().slice(0, count).map(item => [item.id, details.cohorts.get(item.id)]))
  const cohortPresentationMetadata = products === undefined ? undefined : {
    schemaVersion: 1, demoOnly: true, source: 'synthetic-demo',
    productsByCohort: Object.fromEntries(eligible().slice(0, products.length).map((item, index) => [item.id, products[index]]))
  }
  return buildGuideRequest(input(), { loadDetails: () => details, cohortPresentationMetadata })
}

function select (context, presentation, count, indexes = Array.from({ length: count }, (_, index) => index)) {
  return {
    block: 'suggested-cohorts',
    tokens: indexes.map(index => cohorts(context)[index].token),
    ...(presentation === undefined ? {} : { presentation })
  }
}

function resolve (format, context, section) {
  if (format === 'structured') return resolveStructuredGuideResponse(JSON.stringify({ sections: [section] }), context)
  const { tokens, ...rest } = section
  return resolveGuideResponse(JSON.stringify({
    ...rest, rows: tokens.map(value => [[{ type: 'token', value }]])
  }), context)
}

async function request (body, dependencies) {
  const server = createServer(dependencies)
  try {
    return await new Promise(resolve => {
      const req = Object.assign(Readable.from([JSON.stringify(body)]), {
        method: 'POST', url: '/api/generate',
        headers: { host: 'localhost:9081', 'content-type': 'application/json' }
      })
      const res = new EventEmitter()
      const chunks = []
      let status
      res.writeHead = code => { status = code }
      res.flushHeaders = () => {}
      res.write = chunk => { chunks.push(chunk); return true }
      res.end = chunk => {
        res.writableEnded = true
        resolve({ status, body: chunks.join('') + (chunk ?? '') })
      }
      server.emit('request', req, res)
    })
  } finally {
    server.removeAllListeners()
  }
}

describe('Suggested Cohorts presentation capability', () => {
  it('guides both output formats to prefer a suitable advertised layout without requiring one', () => {
    const context = contextFor()
    for (const request of [context.request, structuredGuideRequest(context)]) {
      const instruction = request.systemInstruction.parts[0].text
      expect(instruction).toMatch(/prefer\s+to choose a suitable advertised layout/)
      expect(instruction).toContain('Do not select unrelated cohorts or omit relevant')
      expect(instruction).toContain('the conventional carousel remains available')
      expect(instruction).toContain('`featured-stack`: one prominent first cohort')
      expect(instruction).toContain('`compact-grid`: four equally prominent cohorts')
    }
    const instruction = structuredGuideRequest(context).systemInstruction.parts[0].text
    expect(instruction).toContain('Only a block whose descriptor advertises')
    expect(instruction).toContain('presentation options may additionally include `presentation`')
  })

  it('keeps legacy requests, descriptors and structured schemas unchanged without negotiation', () => {
    for (const extra of [{}, { capabilities: [] }]) {
      const context = buildGuideRequest({ ...role(), ...extra })
      expect(context).not.toHaveProperty('cohortSelection')
      expect(descriptor(context)).toEqual({
        name: 'suggested-cohorts', repeatable: false, candidateSource: 'cohorts'
      })
      const schema = structuredGuideRequest(context).generationConfig.responseSchema.properties.sections.items
      expect(schema).not.toHaveProperty('anyOf')
      expect(schema.required).toEqual(['block', 'tokens'])
      for (const format of ['structured', 'delimited']) {
        const result = resolve(format, context, select(context, undefined, 2))
        expect(result).not.toHaveProperty('cohortCandidates')
        expect(result.sections[0]).not.toHaveProperty('presentation')
        expect(() => resolve(format, context, select(context, 'wide-pair', 2))).toThrow()
      }
    }
  })

  it.each([
    [1, ['spotlight']],
    [2, ['wide-pair', 'spotlight']],
    [3, ['wide-pair', 'spotlight']],
    [4, ['featured-stack', 'compact-grid', 'wide-pair', 'spotlight']]
  ])('advertises only feasible presentations for %s eligible cohorts', (count, expected) => {
    const context = contextFor(count)
    expect(descriptor(context).presentationOptions.map(item => item.key)).toEqual(expected)
    const branches = structuredGuideRequest(context).generationConfig.responseSchema.properties.sections.items.anyOf
    expect(branches).toHaveLength(2)
    expect(branches[1].properties.presentation.enum).toEqual(expected)
    expect(branches.every(branch => branch.additionalProperties === false)).toBe(true)
    expect(branches[1].properties.tokens.items.enum).toEqual(cohorts(context).map(item => item.token))
  })

  it('keeps a valid empty collection without advertising cohort choices or producing a decision', () => {
    const context = contextFor(0)
    expect(descriptor(context)).toBeUndefined()
    expect(context.availableBlocks).not.toContain('suggested-cohorts')
    expect(context.cohortSelection.presentations).toEqual([])
    expect(structuredGuideRequest(context).generationConfig.responseSchema.properties.sections.items)
      .not.toHaveProperty('anyOf')
    const result = resolveStructuredGuideResponse(JSON.stringify({
      sections: [{ block: 'learning-stats', tokens: [payload(context).candidates.metrics[0].token] }]
    }), context)
    expect(result.cohortCandidates).toEqual([])
    expect(result.sections[0]).not.toHaveProperty('presentation')
    expect(() => resolve('structured', context, { block: 'suggested-cohorts', tokens: [], presentation: 'spotlight' }))
      .toThrow()
  })

  it('does not advertise comparison or reveal canonical cohort IDs without approved metadata', () => {
    const context = contextFor()
    expect(descriptor(context).presentationOptions.map(item => item.key)).not.toContain('comparison-table')
    expect(cohorts(context).every(item => !Object.hasOwn(item, 'id') && !Object.hasOwn(item, 'products'))).toBe(true)
    for (const item of eligible()) expect(JSON.stringify(payload(context))).not.toContain(item.id)
    expect(context.cohortSelection.eligibleCohorts).toEqual(eligible())
  })

  it('rejects invalid source data before creating an AI client', async () => {
    const sourceError = new DetailDataError(503, 'cohortFile:unavailable', 'Synthetic cohort details could not be loaded.')
    const createClient = jest.fn()
    await expect(generateCompleteGuideContent(input(), {
      createClient, loadDetails: () => { throw sourceError }
    })).rejects.toBe(sourceError)
    expect(createClient).not.toHaveBeenCalled()
    const details = loadDetailData()
    details.cohorts.values().next().value.status = 'ENROLLED'
    expect(() => buildGuideRequest(input(), { loadDetails: () => details })).toThrow()
  })
})

describe.each(['structured', 'delimited'])('%s cohort presentation validation', format => {
  it.each([
    ['spotlight', 1], ['wide-pair', 2], ['featured-stack', 4], ['compact-grid', 4],
    ['comparison-table', 2], ['comparison-table', 3]
  ])('resolves %s with %s trusted records in selected order', (key, count) => {
    const context = contextFor(8, [['Synthetic shared product'], ['Synthetic shared product'], ['Synthetic shared product']])
    const indexes = Array.from({ length: count }, (_, index) => count - index - 1)
    const section = select(context, key, count, indexes)
    const result = resolve(format, context, section)
    const selected = result.sections[0]
    expect(selected.items.map(source => source.item)).toEqual(indexes.map(index => eligible()[index]))
    expect(selected.items.map(source => source.ref)).toEqual(indexes.map(index => cohorts(context)[index].ref))
    expect(selected.presentation).toEqual({
      key, ...(key === 'featured-stack' ? { featuredCohortId: eligible()[indexes[0]].id } : {})
    })
    expect(result.cohortCandidates).toEqual(eligible())
    selected.items[0].item.title = 'Changed detached selection'
    result.cohortCandidates[0].title = 'Changed detached fallback'
    expect(context.cohortSelection.eligibleCohorts).toEqual(eligible())
    expect(context.tokenMap.get(`suggested-cohorts:${section.tokens[0]}`).item.title)
      .toBe(eligible()[indexes[0]].title)
  })

  it.each([
    ['spotlight', 2], ['wide-pair', 1], ['featured-stack', 3], ['compact-grid', 2],
    ['comparison-table', 4], ['fallback-carousel', 2], ['loading', 1], ['unknown', 1], [null, 1], ['', 2]
  ])('drops invalid presentation %s with count %s but retains selected records', (key, count) => {
    const context = contextFor(8, [['Synthetic product'], ['Synthetic product']])
    const result = resolve(format, context, select(context, key, count))
    expect(result.sections[0]).not.toHaveProperty('presentation')
    expect(result.sections[0].items.map(source => source.item)).toEqual(eligible().slice(0, count))
    expect(result.cohortCandidates).toEqual(eligible())
  })

  it.each(['duplicate', 'unknown', 'cross-block', 'cross-request', 'canonical-id'])('rejects %s references', kind => {
    const context = contextFor()
    const section = select(context, 'wide-pair', 2)
    const foreign = {
      duplicate: section.tokens[0],
      unknown: '{{candidate:ref:unknown}}',
      'cross-block': payload(context).candidates.discovery[0].token,
      'cross-request': cohorts(contextFor())[0].token,
      'canonical-id': eligible()[0].id
    }
    section.tokens[1] = foreign[kind]
    expect(() => resolve(format, context, section)).toThrow()
    expect(context.cohortSelection.eligibleCohorts).toEqual(eligible())
  })

  it('falls back without comparison when shared product evidence is unavailable', () => {
    const absent = contextFor()
    expect(resolve(format, absent, select(absent, 'comparison-table', 2)).sections[0])
      .not.toHaveProperty('presentation')
    const partial = contextFor(8, [['A', 'B'], ['B', 'C'], ['A', 'C']])
    expect(descriptor(partial).presentationOptions.map(item => item.key)).toContain('comparison-table')
    expect(resolve(format, partial, select(partial, 'comparison-table', 3)).sections[0])
      .not.toHaveProperty('presentation')
    const disjoint = contextFor(8, [['A'], ['A'], ['B']])
    expect(resolve(format, disjoint, select(disjoint, 'comparison-table', 2, [0, 2])).sections[0])
      .not.toHaveProperty('presentation')
  })

  it.each(['featuredReference', 'title', 'id', 'rationale', 'image', 'products'])('rejects model-authored %s fields', field => {
    const context = contextFor()
    const section = { ...select(context, 'featured-stack', 4), [field]: 'Invented value' }
    expect(() => resolve(format, context, section)).toThrow()
  })

  it('retains the legacy carousel selection when presentation is omitted, without affecting other blocks', () => {
    const context = contextFor()
    expect(resolve(format, context, select(context, undefined, 5)).sections[0]).not.toHaveProperty('presentation')
    const recommendation = {
      block: 'recommended-learnings', tokens: [payload(context).candidates.discovery[0].token]
    }
    expect(resolve(format, context, recommendation).sections[0].items).toHaveLength(1)
    expect(() => resolve(format, context, { ...recommendation, presentation: 'spotlight' })).toThrow()
  })
})

describe('Adaptive backend generation and negotiation boundaries', () => {
  it('rejects extra facts hidden inside adaptive token rows', () => {
    const context = contextFor()
    const token = cohorts(context)[0].token
    expect(() => resolveGuideResponse(JSON.stringify({
      block: 'suggested-cohorts', presentation: 'spotlight',
      rows: [[[{ type: 'token', value: token, title: 'Invented title' }]]]
    }), context)).toThrow('no source facts')
  })

  describe('Cohort metadata handoff and recovery', () => {
    const pageInput = { learnerId: 'DEMO_USER_012', capabilities }
    function provider (format, selection = 'valid') {
      const text = request => {
        if (selection === 'malformed') return '{"sections":['
        const candidates = JSON.parse(request.contents[0].parts[0].text).candidates.cohorts
        const tokens = [candidates[selection === 'missing' || selection === 'unsupported' ? 1 : 3].token, candidates[0].token]
        if (selection === 'unknown') tokens[0] = '{{candidate:unknown}}'
        if (selection === 'duplicate') tokens[0] = tokens[1]
        const section = {
          block: 'suggested-cohorts',
          ...(selection === 'missing' ? {} : {
            presentation: selection === 'unsupported' ? 'loading' : 'wide-pair'
          })
        }
        return format === 'structured'
          ? JSON.stringify({ sections: [{ ...section, tokens }] })
          : JSON.stringify({ ...section, rows: tokens.map(value => [[{ type: 'token', value }]]) })
      }
      return {
        createClient: () => ({
          guideOutputFormat: format,
          generateContent: async request => text(request),
          async * streamContent (request) { yield text(request) }
        })
      }
    }

    it.each(['structured', 'delimited'])('serializes selected order and the full detached snapshot (%s)', async format => {
      const dependencies = { provider: provider(format), wait: async () => {} }
      const buffered = await buildCompleteGuideEvents(pageInput, dependencies)
      const streamed = []
      for await (const event of streamCompleteGuideEvents(pageInput, dependencies)) streamed.push(event)
      expect(streamed).toEqual(buffered)
      const wire = JSON.parse(JSON.stringify(buffered))
      expect(wire[0].items).toEqual(eligible())
      const section = wire.find(event => event.block === 'suggested-cohorts' && event.type === 'section')
      expect(section.cohortPresentation.selectedCohortIds).toEqual([eligible()[3].id, eligible()[0].id])
      expect(section.html.indexOf(eligible()[3].id)).toBeLessThan(section.html.indexOf(eligible()[0].id))
      section.cohortPresentation.selectedCohortIds.reverse()
      wire[0].items[0].title = 'mutated wire copy'
      expect(buffered[0].items).toEqual(eligible())
      expect(buffered[2].cohortPresentation.selectedCohortIds).toEqual([eligible()[3].id, eligible()[0].id])
      expect(JSON.stringify(buffered)).not.toContain('{{candidate:')
    })

    it.each(['unknown', 'duplicate', 'malformed'])('retains the snapshot after %s selection in both paths', async selection => {
      const dependencies = { provider: provider('structured', selection), wait: async () => {} }
      await expect(buildCompleteGuideEvents(pageInput, dependencies)).rejects.toMatchObject({
        guideEvents: [expect.objectContaining({ type: 'cohort-candidates', items: eligible() }), expect.any(Object)]
      })
      const events = []
      await expect((async () => {
        for await (const event of streamCompleteGuideEvents(pageInput, dependencies)) events.push(event)
      })()).rejects.toThrow()
      expect(events[0].items).toEqual(eligible())
      expect(events.filter(event => event.type === 'section').map(event => event.block)).toEqual(['personalized-hero-carousel'])
    })

    it.each([
      ['structured', 'missing'], ['structured', 'unsupported'],
      ['delimited', 'missing'], ['delimited', 'unsupported']
    ])('retains selected order with %s format and %s layout', async (format, selection) => {
      const dependencies = { provider: provider(format, selection), wait: async () => {} }
      const buffered = await buildCompleteGuideEvents(pageInput, dependencies)
      const streamed = []
      for await (const event of streamCompleteGuideEvents(pageInput, dependencies)) streamed.push(event)
      expect(streamed).toEqual(buffered)
      const section = buffered.find(event => event.type === 'section' && event.block === 'suggested-cohorts')
      expect(section).not.toHaveProperty('cohortPresentation')
      expect(section.html.indexOf(eligible()[1].id)).toBeLessThan(section.html.indexOf(eligible()[0].id))
      expect(section.html.match(/<h3>/g)).toHaveLength(2)
      expect(buffered[0].items).toEqual(eligible())
    })

    it('does not regenerate solely because presentation metadata is missing', async () => {
      const generateContent = jest.fn(async request => {
        const values = JSON.parse(request.contents[0].parts[0].text).candidates.cohorts
        return JSON.stringify({
          sections: [{ block: 'suggested-cohorts', tokens: [values[1].token, values[0].token] }]
        })
      })
      const events = await buildCompleteGuideEvents(pageInput, {
        provider: { createClient: () => ({ guideOutputFormat: 'structured', generateContent }) }
      })
      expect(generateContent).toHaveBeenCalledTimes(1)
      expect(events.find(event => event.type === 'section' && event.block === 'suggested-cohorts'))
        .not.toHaveProperty('cohortPresentation')
    })

    it.each(['provider failure', 'timeout'])('emits fallback data before a client can fail: %s', async label => {
      const createClient = jest.fn(() => { throw new TextGenerationError('ollama', 503, label) })
      const iterator = streamCompleteGuideEvents(pageInput, { provider: { createClient } })
      const first = await iterator.next()
      expect(first.value).toEqual({ type: 'cohort-candidates', block: 'suggested-cohorts', version: 1, items: eligible() })
      expect(createClient).not.toHaveBeenCalled()
      await iterator.next()
      expect(createClient).not.toHaveBeenCalled()
      await expect(iterator.next()).rejects.toThrow(label)
    })

    it.each([400, 503])('retains HTTP %s and serializes recoverable buffered events on the existing route', async status => {
      const result = await request(pageInput, {
        generateGuide: value => buildCompleteGuideEvents(value, {
          provider: { createClient: () => { throw new TextGenerationError('copilot', status, 'Unavailable') } }
        })
      })
      expect(result.status).toBe(status)
      const body = JSON.parse(result.body)
      expect(body.error).toBeTruthy()
      expect(body.events[0].items).toEqual(eligible())
      expect(body.events.some(event => event.type === 'done')).toBe(false)
    })

    it('serializes the early snapshot and an error, not success, on streaming provider failure', async () => {
      const result = await request({ ...pageInput, stream: true }, {
        streamGuide: value => streamCompleteGuideEvents(value, {
          provider: { createClient: () => { throw new TextGenerationError('copilot', 503, 'Unavailable') } }
        })
      })
      const events = result.body.trim().split('\n').map(line => JSON.parse(line))
      expect(result.status).toBe(200)
      expect(events[0].items).toEqual(eligible())
      expect(events.map(event => event.type)).toEqual(['cohort-candidates', 'section', 'error'])
      expect(JSON.stringify(events)).not.toContain('{{candidate:')
    })

    it('retains an unrelated streamed section on timeout without changing bounded retry behavior', async () => {
      const streamContent = jest.fn(async function * (request) {
        const input = JSON.parse(request.contents[0].parts[0].text)
        const source = input.blockDescriptors.find(item => item.name === 'learning-stats').candidateSource
        yield `${JSON.stringify({
          block: 'learning-stats', rows: [[[{ type: 'token', value: input.candidates[source][0].token }]]]
        })}\n===\n`
        throw new TextGenerationError('ollama', 504, 'Timeout')
      })
      const events = []
      await expect((async () => {
        for await (const event of streamCompleteGuideEvents(pageInput, {
          provider: { createClient: () => ({ streamContent }) }, wait: async () => {}
        })) events.push(event)
      })()).rejects.toThrow('Timeout')
      expect(streamContent).toHaveBeenCalledTimes(1)
      expect(events.map(event => event.type)).toEqual(['cohort-candidates', 'section', 'section'])
      expect(events[2].block).toBe('learning-stats')
    })

    it('preserves successfully rendered unrelated sections when later buffered rendering fails', async () => {
      const context = contextFor()
      const stats = resolveStructuredGuideResponse(JSON.stringify({
        sections: [{ block: 'learning-stats', tokens: [context.candidateTokensByBlock['learning-stats'][0]] }]
      }), context).sections[0]
      await expect(buildCompleteGuideEvents(pageInput, {
        generateContent: async () => ({ sections: [stats, stats] })
      })).rejects.toMatchObject({
        guideEvents: [
          expect.objectContaining({ items: eligible() }), expect.any(Object),
          expect.objectContaining({ block: 'learning-stats' })
        ]
      })
    })

    it('keeps a valid empty snapshot distinct from a source-data failure', async () => {
      const details = loadDetailData()
      details.cohorts = new Map()
      const failClient = () => { throw new TextGenerationError('copilot', 503, 'Unavailable') }
      await expect(buildCompleteGuideEvents(pageInput, {
        provider: { loadDetails: () => details, createClient: failClient }
      })).rejects.toMatchObject({
        guideEvents: [expect.objectContaining({ items: [] }), expect.any(Object)]
      })
      const iterator = streamCompleteGuideEvents(pageInput, {
        provider: { loadDetails: () => { throw new Error('Invalid source') }, createClient: failClient }
      })
      await expect(iterator.next()).rejects.toThrow('Invalid source')
      await expect(buildCompleteGuideEvents(pageInput, {
        provider: { loadDetails: () => { throw new Error('Invalid source') }, createClient: failClient }
      })).rejects.not.toHaveProperty('guideEvents')
    })
  })

  it.each(['structured', 'delimited'])('retains candidates after malformed %s output', format => {
    const context = contextFor()
    let failure
    try {
      if (format === 'structured') resolveStructuredGuideResponse('{"sections":[', context)
      else resolveGuideResponse('{"block":', context)
    } catch (error) { failure = error }
    expect(failure.cohortCandidates).toEqual(eligible())
  })

  it('hands off the internal decision without changing the existing cohort rows', async () => {
    let internal
    const provider = {
      createClient: () => ({
        guideOutputFormat: 'structured',
        generateContent: async request => {
          const candidates = JSON.parse(request.contents[0].parts[0].text).candidates.cohorts
          return JSON.stringify({
            sections: [{ block: 'suggested-cohorts', tokens: candidates.slice(0, 4).map(item => item.token), presentation: 'featured-stack' }]
          })
        }
      })
    }
    const events = await buildCompleteGuideEvents({ learnerId: 'DEMO_USER_012', capabilities }, {
      provider,
      generateContent: async (value, dependencies) => {
        internal = await generateCompleteGuideContent(value, dependencies)
        return internal
      }
    })
    expect(internal.cohortCandidates).toEqual(eligible())
    expect(internal.sections[0].presentation).toEqual({ key: 'featured-stack', featuredCohortId: eligible()[0].id })
    expect(events.map(event => event.type)).toEqual(['cohort-candidates', 'section', 'section', 'done'])
    expect(events[0].items).toEqual(eligible())
    expect(events[2].html).toContain(`/cohort/${eligible()[0].id}`)
    expect(events[2].cohortPresentation).toEqual({
      block: 'suggested-cohorts', version: 1, presentation: 'featured-stack',
      selectedCohortIds: eligible().slice(0, 4).map(item => item.id)
    })
    expect(JSON.stringify(events)).not.toContain('{{candidate:')
  })

  it('forwards the capability into streaming selection and hands off a section-bound decision', async () => {
    const events = []
    let advertised
    for await (const event of streamCompleteGuideEvents({ learnerId: 'DEMO_USER_012', capabilities }, {
      provider: {
        createClient: () => ({
          guideOutputFormat: 'structured',
          async * streamContent (request) {
            const value = JSON.parse(request.contents[0].parts[0].text)
            advertised = value.blockDescriptors.find(item => item.name === 'suggested-cohorts').presentationOptions
            yield JSON.stringify({
              sections: [{ block: 'suggested-cohorts', tokens: [value.candidates.cohorts[0].token], presentation: 'spotlight' }]
            })
          }
        })
      }
    })) events.push(event)
    expect(advertised.map(item => item.key)).toContain('spotlight')
    expect(events.map(event => event.type)).toEqual(['cohort-candidates', 'section', 'section', 'done'])
    expect(events[0].items).toEqual(eligible())
    expect(events[2].cohortPresentation.presentation).toBe('spotlight')
  })

  it.each([false, true])('validates and forwards an optional capability on the existing route (stream=%s)', async stream => {
    const received = []
    const dependencies = {
      generateGuide: async value => { received.push(value); return [{ type: 'done' }] },
      async * streamGuide (value) { received.push(value); yield { type: 'done' } }
    }
    for (const extra of [{}, { capabilities }]) {
      const result = await request({ learnerId: 'DEMO_USER_012', stream, ...extra }, dependencies)
      expect(result.status).toBe(200)
      expect(received[received.length - 1].capabilities).toEqual(extra.capabilities)
    }
  })

  it.each([
    ['suggestedCohortsPresentationV2'], ['unknown'], [COHORT_PRESENTATION_CAPABILITY, COHORT_PRESENTATION_CAPABILITY],
    [true], COHORT_PRESENTATION_CAPABILITY, true, null, {}
  ].map(value => [value]))('rejects unsupported capability input %j before generation', async value => {
    const generateGuide = jest.fn()
    const result = await request({ learnerId: 'DEMO_USER_012', capabilities: value }, { generateGuide })
    expect(result.status).toBe(400)
    expect(generateGuide).not.toHaveBeenCalled()
  })

  it('rejects the removed context-v1 mode and browser-supplied comparison metadata', async () => {
    for (const extra of [
      { mode: 'context-v1', stream: true },
      { mode: 'context-v1', stream: true, capabilities },
      { capabilities, cohortPresentationMetadata: { productsByCohort: {} } }
    ]) {
      const generateGuide = jest.fn()
      const result = await request({ learnerId: 'DEMO_USER_012', ...extra }, { generateGuide })
      expect(result.status).toBe(400)
      expect(generateGuide).not.toHaveBeenCalled()
    }
  })
})
