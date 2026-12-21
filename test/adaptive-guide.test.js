const { loadRoleContext } = require('../actions/mock-profile/context')
const {
  ADAPTIVE_PRESENTATIONS, COHORT_PRESENTATION_CAPABILITY, buildGuideRequest,
  structuredGuideRequest, resolveStructuredGuideResponse, resolveGuideResponse
} = require('../actions/ai-content/complete-guide')
const { buildCompleteGuideEvents, streamCompleteGuideEvents } = require('../actions/ai-content/complete-guide-page')

const capabilities = Object.values(ADAPTIVE_PRESENTATIONS).map(item => item.capability)
const input = context => JSON.parse(context.request.contents[0].parts[0].text)
const role = () => {
  const context = structuredClone(loadRoleContext('DEMO_USER_012'))
  const enrollments = context.learnerContext.activity.enrollments
  const program = enrollments.find(item => item.type === 'learningProgram')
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
    expect(schema.anyOf).toHaveLength(4)
    expect(schema.anyOf.slice(1).map(branch => branch.properties.block.enum[0]))
      .toEqual(Object.keys(ADAPTIVE_PRESENTATIONS))
    expect(() => buildGuideRequest({ ...role(), capabilities: [...capabilities, capabilities[0]] })).toThrow()
    expect(() => buildGuideRequest({ ...role(), capabilities: ['unknown'] })).toThrow()
    expect(() => buildGuideRequest({ ...role(), capabilities: [...capabilities, COHORT_PRESENTATION_CAPABILITY] })).not.toThrow()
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
})
