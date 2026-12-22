const { loadRoleContext } = require('../actions/mock-profile/context')
const {
  ADAPTIVE_PRESENTATIONS, COHORT_PRESENTATION_CAPABILITY, buildGuideRequest,
  structuredGuideRequest, resolveStructuredGuideResponse, resolveGuideResponse, normalizeAdaptivePresentation
} = require('../actions/ai-content/complete-guide')
const { buildCompleteGuideEvents, streamCompleteGuideEvents } = require('../actions/ai-content/complete-guide-page')

const capabilities = Object.values(ADAPTIVE_PRESENTATIONS).map(item => item.capability)
const requiredSections = [
  'suggested-cohorts', 'continue-learning', 'recommended-learnings', 'personalized-learning-paths'
]
const input = context => JSON.parse(context.request.contents[0].parts[0].text)
const role = () => {
  const context = structuredClone(loadRoleContext('DEMO_USER_012'))
  const enrollments = context.learnerContext.activity.enrollments
  const program = enrollments.find(item => item.type === 'learningProgram')
  context.learnerContext.activity.enrollments = enrollments.filter(item =>
    item.type !== 'learningProgram' || item.loId === program.loId)
  context.learnerContext.learning.programs = context.learnerContext.learning.programs.filter(item => item.loId === program.loId)
  const started = enrollments.find(item => item.type === 'course' && item.state === 'STARTED')
  context.learnerContext.catalog.learningPrograms.find(item => item.id === program.loId).courseIds = [started.loId]
  context.learnerContext.learning.programs.find(item => item.loId === program.loId).courseIds = [started.loId]
  program.state = started.state
  program.progressPercent = started.progressPercent
  return context
}
const contextFor = () => buildGuideRequest({ ...role(), capabilities })
const tokens = (context, name) => context.candidateTokensByBlock[name]
const resolve = (context, sections) => resolveStructuredGuideResponse(JSON.stringify({ sections }), context)
const section = (context, block, presentation, selected = tokens(context, block)) => ({
  block, tokens: selected, ...(presentation === undefined ? {} : { presentation })
})

describe('Complete-guide adaptive presentation contract', () => {
  it('advertises only negotiated, available block-specific choices', () => {
    const context = contextFor()
    const descriptors = input(context).blockDescriptors
    for (const [block, spec] of Object.entries(ADAPTIVE_PRESENTATIONS)) {
      expect(descriptors.find(item => item.name === block).presentationOptions.map(item => item.key)).toEqual(spec.keys)
    }
    expect(JSON.stringify(descriptors)).not.toContain('milestone-roadmap')
    expect(input(context).candidates.paths[0]).toEqual({
      ref: expect.any(String), token: expect.any(String), kind: 'learning-path', stepCount: 1
    })
    expect(descriptors.find(item => item.name === 'suggested-cohorts')).not.toHaveProperty('presentationOptions')
    const without = buildGuideRequest({ ...loadRoleContext('DEMO_USER_012'), capabilities })
    expect(input(without).blockDescriptors.find(item => item.name === 'learning-path')).toBeUndefined()
    const legacy = buildGuideRequest(loadRoleContext('DEMO_USER_012'))
    expect(input(legacy).blockDescriptors.find(item => item.name === 'continue-learning')).not.toHaveProperty('presentationOptions')
    const schema = structuredGuideRequest(context).generationConfig.responseSchema.properties.sections.items
    expect(schema.anyOf).toHaveLength(Object.keys(ADAPTIVE_PRESENTATIONS).length + 1)
    expect(schema.anyOf.slice(1).map(branch => branch.properties.block.enum[0]))
      .toEqual(Object.keys(ADAPTIVE_PRESENTATIONS))
    expect(() => buildGuideRequest({ ...role(), capabilities: [...capabilities, capabilities[0]] })).toThrow()
    expect(() => buildGuideRequest({ ...role(), capabilities: ['unknown'] })).toThrow()
    expect(() => buildGuideRequest({ ...role(), capabilities: [...capabilities, COHORT_PRESENTATION_CAPABILITY] })).not.toThrow()
  })

  it('requires requested My Hub sections only when eligible candidates exist', () => {
    const context = buildGuideRequest({ ...role(), capabilities, requiredSections })
    expect(context.requiredSections).toEqual(requiredSections)
    expect(input(context).requiredSections).toEqual(requiredSections)
    expect(context.request.systemInstruction.parts[0].text).toContain(requiredSections.join(', '))

    const withoutStartedCourses = role()
    withoutStartedCourses.learnerContext.activity.enrollments =
      withoutStartedCourses.learnerContext.activity.enrollments.filter(item => item.state !== 'STARTED' || item.type !== 'course')
    withoutStartedCourses.learnerContext.summary.overall.started = 0
    const filtered = buildGuideRequest({ ...withoutStartedCourses, capabilities, requiredSections })
    expect(filtered.requiredSections).not.toContain('continue-learning')
    expect(filtered.availableBlocks).not.toContain('continue-learning')
    expect(filtered.requiredSections).toEqual(requiredSections.filter(block => block !== 'continue-learning'))
    expect(() => buildGuideRequest({ ...role(), requiredSections: ['achievements'] })).toThrow()
  })

  it('rejects a response that omits an eligible required section', () => {
    const context = buildGuideRequest({ ...role(), capabilities, requiredSections })
    const selected = [
      section(context, 'suggested-cohorts', undefined, tokens(context, 'suggested-cohorts').slice(0, 1)),
      section(context, 'continue-learning', undefined, tokens(context, 'continue-learning')),
      section(context, 'recommended-learnings', undefined, tokens(context, 'recommended-learnings').slice(0, 1))
    ]
    expect(() => resolve(context, selected))
      .toThrow('The guide response omitted eligible section personalized-learning-paths.')
  })

  it.each(['structured', 'delimited'])('resolves %s selected records and fallback independently', format => {
    const context = contextFor()
    const recommendations = tokens(context, 'recommended-learning').slice(0, 2).reverse()
    const selections = [
      section(context, 'continue-learning', 'featured-progress', [...tokens(context, 'continue-learning')].reverse()),
      section(context, 'recommended-learning', 'compact-list', recommendations),
      section(context, 'learning-path', 'compact-stepper')
    ]
    const result = format === 'structured' ? resolve(context, selections) : resolveGuideResponse(
      selections.map(({ tokens: selected, ...rest }) => JSON.stringify({
        ...rest, rows: selected.map(value => [[{ type: 'token', value }]])
      })).join('\n===\n'), context
    )
    expect(result.sections.map(item => item.presentation.key)).toEqual(['featured-progress', 'compact-list', 'compact-stepper'])
    expect(result.sections[1].items.map(item => `{{candidate:${item.ref}}}`)).toEqual(recommendations)
    expect(result.sections[2].items[0].item.items).toEqual(
      context.tokenMap.get(`learning-path:${tokens(context, 'learning-path')[0]}`).item.items
    )
    for (const [block, key, fallback] of [
      ['continue-learning', 'compact-list', 'progress-grid'],
      ['recommended-learning', 'featured-discovery', 'discovery-grid'],
      ['recommended-learning', 'format-shelves', 'discovery-grid'],
      ['learning-path', 'milestone-roadmap', 'guided-timeline'],
      ['learning-path', { arbitrary: true }, 'guided-timeline'],
      ['learning-path', undefined, 'guided-timeline']
    ]) {
      const selected = tokens(context, block).slice(0, block === 'continue-learning' ? undefined : 1)
      const result = resolve(context, [section(context, block, key, selected)]).sections[0]
      expect(result.presentation.key).toBe(fallback)
      expect(result.items.map(item => `{{candidate:${item.ref}}}`)).toEqual(selected)
    }
  })

  it('accepts format shelves only for explicit distinct trusted formats', () => {
    const context = contextFor()
    const selected = tokens(context, 'recommended-learning')
    const first = context.tokenMap.get(`recommended-learning:${selected[0]}`)
    const second = context.tokenMap.get(`recommended-learning:${selected[1]}`)
    first.catalogItem.deliveryFormat = 'VILT'
    second.catalogItem.deliveryFormat = 'On-Demand'
    expect(resolve(context, [section(context, 'recommended-learning', 'format-shelves', selected.slice(0, 2))])
      .sections[0].presentation.key).toBe('format-shelves')
    delete second.catalogItem.deliveryFormat
    expect(resolve(context, [section(context, 'recommended-learning', 'format-shelves', selected.slice(0, 2))])
      .sections[0].presentation.key).toBe('discovery-grid')
  })

  it('accepts the resume hero only for a single started course', () => {
    const spec = ADAPTIVE_PRESENTATIONS['continue-learning']
    expect(normalizeAdaptivePresentation(spec, 'resume-hero', [{}])).toBe('resume-hero')
    expect(normalizeAdaptivePresentation(spec, 'resume-hero', [{}, {}])).toBe('progress-grid')
    expect(normalizeAdaptivePresentation(spec, 'resume-hero', [])).toBe('progress-grid')
  })

  it('validates collection layouts against selected counts and recorded states', () => {
    const recommendations = ADAPTIVE_PRESENTATIONS['recommended-learnings']
    const paths = ADAPTIVE_PRESENTATIONS['personalized-learning-paths']
    expect(normalizeAdaptivePresentation(recommendations, 'featured-shelf', [{}])).toBe('mixed-shelf')
    expect(normalizeAdaptivePresentation(recommendations, 'single-recommendation', [{}])).toBe('single-recommendation')
    expect(normalizeAdaptivePresentation(paths, 'continue-path-hero', [
      { item: { state: 'STARTED' } }, { item: { state: 'ENROLLED' } }
    ])).toBe('continue-path-hero')
    expect(normalizeAdaptivePresentation(paths, 'continue-path-hero', [
      { item: { state: 'STARTED' } }, { item: { state: 'STARTED' } }
    ])).toBe('status-grouped')
    expect(normalizeAdaptivePresentation(paths, 'single-path', [{ state: 'STARTED' }])).toBe('status-grouped')
    expect(normalizeAdaptivePresentation(paths, 'single-path', [{ state: 'ENROLLED' }])).toBe('single-path')
    expect(normalizeAdaptivePresentation(paths, 'path-list', Array(5).fill({ state: 'ENROLLED' }))).toBe('path-list')
    expect(normalizeAdaptivePresentation(ADAPTIVE_PRESENTATIONS['continue-learning'], 'scrolling-row',
      Array(5).fill({}))).toBe('progress-grid')
  })

  it('rejects duplicate, foreign, incomplete, and model-authored selections', () => {
    const context = contextFor()
    const selected = tokens(context, 'recommended-learning')
    for (const invalid of [[selected[0], selected[0]], [tokens(contextFor(), 'recommended-learning')[0]],
      ['course:invented'], [tokens(context, 'learning-path')[0]]]) {
      expect(() => resolve(context, [section(context, 'recommended-learning', 'compact-list', invalid)])).toThrow()
    }
    expect(() => resolve(context, [section(context, 'continue-learning', 'progress-grid',
      tokens(context, 'continue-learning').slice(0, 1))])).toThrow()
    expect(() => resolve(context, [{ ...section(context, 'learning-path', 'compact-stepper'), title: 'invented' }])).toThrow()
    expect(() => resolveGuideResponse(JSON.stringify({
      block: 'learning-path', presentation: 'compact-stepper',
      rows: [[[{ type: 'token', value: tokens(context, 'learning-path')[0], title: 'invented' }]]]
    }), context)).toThrow()
  })

  it('transports multiple selected blocks in order and leaves omitted blocks absent', async () => {
    const roleContext = role()
    const createClient = () => ({
      guideOutputFormat: 'structured',
      generateContent: async request => {
        const candidates = JSON.parse(request.contents[0].parts[0].text).candidates
        return JSON.stringify({ sections: [
          { block: 'learning-path', tokens: [candidates.paths[0].token], presentation: 'compact-stepper' },
          { block: 'continue-learning', tokens: candidates.started.map(item => item.token), presentation: 'resume-list' }
        ] })
      }
    })
    const events = await buildCompleteGuideEvents({ learnerId: 'DEMO_USER_012', roleContext, capabilities },
      { provider: { createClient } })
    expect(events.map(item => item.block).filter(Boolean))
      .toEqual(['personalized-hero-carousel', 'learning-path', 'continue-learning'])
    expect(events.slice(1, 3).map(item => item.adaptivePresentation.presentation))
      .toEqual(['compact-stepper', 'resume-list'])
    expect(JSON.stringify(events)).not.toContain('{{candidate:')
    const streamClient = () => ({
      guideOutputFormat: 'structured',
      async * streamContent (request) { yield await createClient().generateContent(request) }
    })
    const streamed = []
    for await (const event of streamCompleteGuideEvents({ learnerId: 'DEMO_USER_012', roleContext, capabilities },
      { provider: { createClient: streamClient } })) streamed.push(event)
    expect(streamed).toEqual(events)
  })

  it('does not complete My Hub when the model omits required eligible sections', async () => {
    const roleContext = role()
    const createClient = () => ({
      guideOutputFormat: 'structured',
      generateContent: async request => {
        const { candidates } = JSON.parse(request.contents[0].parts[0].text)
        return JSON.stringify({ sections: [
          { block: 'continue-learning', tokens: candidates.started.map(item => item.token) }
        ] })
      }
    })
    await expect(buildCompleteGuideEvents({
      learnerId: 'DEMO_USER_012', roleContext, capabilities, requiredSections
    }, { provider: { createClient } })).rejects.toThrow('The guide response omitted eligible section suggested-cohorts.')
  })

  it('transports collection presentations with source-backed selected records', async () => {
    const roleContext = role()
    const createClient = () => ({
      guideOutputFormat: 'structured',
      generateContent: async request => {
        const { candidates } = JSON.parse(request.contents[0].parts[0].text)
        return JSON.stringify({ sections: [
          {
            block: 'recommended-learnings', tokens: [candidates.discovery[0].token],
            presentation: 'single-recommendation'
          },
          {
            block: 'personalized-learning-paths', tokens: [candidates.programs[0].token],
            presentation: 'continue-path-hero'
          }
        ] })
      }
    })
    const events = await buildCompleteGuideEvents({ learnerId: 'DEMO_USER_012', roleContext, capabilities },
      { provider: { createClient } })
    expect(events.slice(1, 3).map(event => event.adaptivePresentation.presentation))
      .toEqual(['single-recommendation', 'continue-path-hero'])
    expect(events[1].html).not.toContain('Progress (%)')
    expect(events[2].html).toContain('State:')
    expect(events[2].html).not.toContain('href="/program/')
  })

  it.each([
    ['DEMO_USER_011', ['ENROLLED'], 'single-path'],
    ['DEMO_USER_012', Array(5).fill('ENROLLED'), 'path-list'],
    ['DEMO_USER_013', Array(3).fill('ENROLLED'), 'title-led-tiles'],
    ['DEMO_USER_014', ['ENROLLED', 'STARTED'], 'status-grouped'],
    ['DEMO_USER_014', ['ENROLLED', 'STARTED'], 'continue-path-hero']
  ])('offers source-backed program layouts for %s: %s', async (learnerId, states, presentation) => {
    const roleContext = loadRoleContext(learnerId)
    const programs = roleContext.learnerContext.activity.enrollments
      .filter(item => item.type === 'learningProgram' && ['ENROLLED', 'STARTED'].includes(item.state))
    expect(programs.map(item => item.state)).toEqual(states)
    const createClient = () => ({
      guideOutputFormat: 'structured',
      generateContent: async request => {
        const candidates = JSON.parse(request.contents[0].parts[0].text).candidates.programs
        expect(candidates.map(item => item.state)).toEqual(states)
        expect(candidates.map(item => item.progressPercent)).toEqual(programs.map(item => item.progressPercent))
        return JSON.stringify({ sections: [{
          block: 'personalized-learning-paths',
          tokens: candidates.map(item => item.token),
          presentation
        }] })
      }
    })
    const events = await buildCompleteGuideEvents({ learnerId, roleContext, capabilities },
      { provider: { createClient } })
    const path = events.find(event => event.block === 'personalized-learning-paths')
    expect(path.adaptivePresentation.presentation).toBe(presentation)
    for (const program of programs) expect(path.html).toContain(program.catalogItem.title)
    expect(events.at(-1).decisions).toContainEqual({
      block: 'personalized-learning-paths', status: 'selected', presentation,
      selectedCount: programs.length, fallbackApplied: false
    })
  })
})
