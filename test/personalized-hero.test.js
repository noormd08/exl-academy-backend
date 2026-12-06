const registry = require('../actions/eds-block-registry/registry')
const { getMockLearnerContext } = require('../actions/mock-learner-context/api')
const { buildEdsBlockData } = require('../actions/eds-block-orchestrator/service')
const { getBlockDataHandlers, buildLearningPathData } = require('../actions/eds-block-orchestrator/handlers')
const { populateEdsBlockJson } = require('../actions/eds-block-populator/service')
const { validatePopulatedBlocks } = require('../actions/eds-block-populator/validation')
const { renderEdsSections } = require('../actions/eds-html-renderer/service')
const { getBlockRenderers } = require('../actions/eds-html-renderer/renderers')
const { planEdsBlocks, planMyHubBlocks } = require('../actions/eds-block-planner/service')
const { resolveMyHubAvailability } = require('../actions/eds-block-planner/availability')
const { validateMyHubPlan } = require('../actions/eds-block-planner/validation')
const { validateRenderingPlan } = require('../actions/eds-block-registry/rendering-plan')
const { buildMockLearnerPage } = require('../actions/mock-learner-page/service')
const { validatePageComposition } = require('../actions/mock-learner-page/validation')
const { PERSONALIZED_HERO: HERO } = require('../actions/shared/learning-blocks')

const ids = Array.from({ length: 10 }, (_, n) => `DEMO_USER_${String(n + 1).padStart(3, '0')}`)
const contexts = new Map()
const expectedCounts = [3, 3, 1, 1, 3, 3, 1, 1, 3, 1]

beforeAll(() => {
  ids.forEach(id => {
    const result = getMockLearnerContext(id)
    if (result.statusCode !== 200) throw new Error('Approved test context unavailable')
    contexts.set(id, result.body)
  })
})
afterEach(() => jest.restoreAllMocks())

function hero (context = contexts.get(ids[0]), dependencies) {
  return buildEdsBlockData({
    learnerContext: context, blockPlan: { schemaVersion: 1, blocks: [HERO] }
  }, dependencies).sections[0].data
}

function synchronize (context, enrollments) {
  context.activity.enrollments = enrollments
  for (const [field, state] of [['enrolledIds', 'ENROLLED'], ['startedIds', 'STARTED'], ['completedIds', 'COMPLETED']]) {
    context.activity[field] = enrollments.filter(item => item.state === state).map(item => item.loId)
  }
  for (const [group, type] of [['courses', 'course'], ['learningPrograms', 'learningProgram'], ['overall', null]]) {
    const items = enrollments.filter(item => !type || item.type === type)
    Object.assign(context.summary[group], {
      activityTotal: items.length,
      enrolled: items.filter(item => item.state === 'ENROLLED').length,
      started: items.filter(item => item.state === 'STARTED').length,
      completed: items.filter(item => item.state === 'COMPLETED').length
    })
  }
  return context
}

function emptyContext () {
  const context = synchronize(structuredClone(contexts.get(ids[1])), [])
  for (const field of ['programs', 'goals', 'skills', 'assessments', 'achievements', 'certificates', 'history', 'sessions']) {
    context.learning[field] = []
  }
  return context
}

function page (learnerId = ids[0], blocks = ['learning-stats']) {
  return buildMockLearnerPage({
    learnerId, dependencies: {
      loadContext: id => ({ statusCode: 200, body: contexts.get(id) }),
      plan: input => planMyHubBlocks(input, {
        createClient: () => ({ generateContent: async () => JSON.stringify({ schemaVersion: 1, blocks }) })
      })
    }
  })
}

describe('backend-owned source-bound Hero', () => {
  it.each(ids)('uses only %s records through semantic, JSON and escaped HTML stages', id => {
    const context = contexts.get(id)
    const before = structuredClone(context)
    const data = buildEdsBlockData({ learnerContext: context, blockPlan: { schemaVersion: 1, blocks: [HERO] } })
    const projected = data.sections[0].data
    expect(projected).toMatchObject({
      schemaVersion: 1, heading: `Welcome, ${context.learner.jobRole}`, status: 'ready'
    })
    expect(projected.items).toHaveLength(expectedCounts[ids.indexOf(id)])
    for (const item of projected.items) {
      expect(context.activity.enrollments.some(enrollment => enrollment.loId === item.loId)).toBe(true)
      expect(item).not.toHaveProperty('image')
      expect(item).not.toHaveProperty('action')
      expect(item).not.toHaveProperty('secondaryAction')
    }
    const populated = populateEdsBlockJson({ blockData: data })
    expect(() => validatePopulatedBlocks(populated)).not.toThrow()
    const output = renderEdsSections({ populatedBlocks: populated })
    expect(output.sections[0]).toMatchObject({ block: HERO, planIndex: 0 })
    expect(output.sections[0].html).toContain(`<h1>Welcome, ${context.learner.jobRole}</h1>`)
    expect(output.omittedSections).toEqual([])
    expect(context).toEqual(before)
  })

  it('keeps exact started-course order then validated program summaries, without legacy membership or award filler', () => {
    const items = hero().items
    expect(items.map(item => [item.id, item.kind, item.progressPercent])).toEqual([
      ['course:17048545', 'course', 40],
      ['course:demo-v2-web-react-components', 'course', 45],
      ['learningProgram:demo-v2-web', 'learningProgram', 57.5]
    ])
    expect(items.some(item => item.kind === 'achievement' || item.id === 'learningProgram:170593')).toBe(false)
    expect(hero(contexts.get(ids[2])).items[0]).toMatchObject({
      kind: 'learningProgram', state: 'ENROLLED', progressPercent: 0
    })
  })

  it('retains all six qualifying source cards rather than an arbitrary three-slide cap or a first-program choice', () => {
    const context = structuredClone(contexts.get(ids[0]))
    const additional = structuredClone(contexts.get(ids[1]))
    synchronize(context, [...context.activity.enrollments, ...additional.activity.enrollments
      .map(item => ({ ...item, learnerId: context.learner.id }))])
    context.learning.programs.push(...additional.learning.programs)
    const items = hero(context).items
    expect(items).toHaveLength(6)
    expect(items.filter(item => item.kind === 'learningProgram').map(item => item.loId)).toEqual([
      'learningProgram:demo-v2-web', 'learningProgram:demo-v2-marketo-journeys'
    ])
    expect(buildLearningPathData({ learnerContext: context })).toMatchObject({
      status: 'blocked', reason: 'learning_program_selection_required'
    })
    expect(new Set(items.map(item => item.id)).size).toBe(items.length)
  })

  it('uses explicit award fallback only without usable ongoing cards, never creates awards from completion', () => {
    const item = hero(contexts.get(ids[6])).items[0]
    expect(item).toMatchObject({
      id: 'achievement:DEMO_USER_007:agile-sequence', kind: 'achievement',
      type: 'PROGRAM_COMPLETION', state: 'COMPLETED', provenance: 'synthetic-demo'
    })
    expect(item).not.toHaveProperty('progressPercent')
    expect(item).not.toHaveProperty('certificateId')
    const context = structuredClone(contexts.get(ids[6]))
    context.learning.achievements = []
    context.learning.certificates = []
    expect(hero(context)).toMatchObject({ status: 'empty', items: [] })
  })

  it('orders controlled explicit awards by supplied timestamp then stable identity', () => {
    const context = structuredClone(contexts.get(ids[6]))
    const [original] = context.learning.achievements
    context.learning.certificates = []
    context.learning.achievements = ['z', 'a', 'later'].map((suffix, index) => ({
      ...original, id: `achievement:DEMO_USER_007:controlled-${suffix}`,
      certificateId: null, awardedAt: index === 2 ? '2026-09-16T16:00:00.000Z' : original.awardedAt
    }))
    expect(hero(context).items.map(item => item.id)).toEqual([
      'achievement:DEMO_USER_007:controlled-later',
      'achievement:DEMO_USER_007:controlled-a',
      'achievement:DEMO_USER_007:controlled-z'
    ])
  })

  it.each([null, NaN, Infinity, -1, 0, 100, '40'])('rejects invalid started progress %p rather than replacing it with zero', progress => {
    const context = structuredClone(contexts.get(ids[0]))
    context.activity.enrollments.find(item => item.type === 'course' && item.state === 'STARTED').progressPercent = progress
    expect(() => hero(context)).toThrow()
  })

  it.each([
    context => { context.catalog.courses = context.catalog.courses.filter(item => item.id !== 'course:17048545') },
    context => { context.activity.enrollments[0].learnerId = ids[1] },
    context => { context.activity.enrollments.push(structuredClone(context.activity.enrollments[0])) },
    context => { context.learning.achievements[0].source = 'unknown-source' },
    context => { context.learning.programs[1].courseIds.reverse() }
  ])('rejects missing references, cross-learner, duplicate or untrusted source data', mutate => {
    const context = structuredClone(contexts.get(ids[0]))
    mutate(context)
    expect(() => hero(context)).toThrow()
  })

  it('omits unsupported program evidence without inventing steps or changing its recorded progress', () => {
    const context = structuredClone(contexts.get(ids[0]))
    context.learning.programs[1].courseIds = null
    expect(hero(context).items.map(item => item.kind)).toEqual(['course', 'course'])
    expect(context.activity.enrollments.find(item => item.loId === 'learningProgram:demo-v2-web').progressPercent).toBe(57.5)
  })

  it('keeps valid empty and evidence-unavailable greeting regions renderable with no fake card', () => {
    const context = emptyContext()
    expect(hero(context)).toMatchObject({ status: 'empty', description: 'No current learning cards are available.', items: [] })
    delete context.learning
    const data = buildEdsBlockData({ learnerContext: context, blockPlan: { schemaVersion: 1, blocks: [HERO] } })
    expect(data.sections[0]).toMatchObject({ status: 'ready', data: { status: 'unavailable', items: [] } })
    const output = renderEdsSections({ populatedBlocks: populateEdsBlockJson({ blockData: data }) })
    expect(output.sections).toHaveLength(1)
    expect(output.omittedSections).toEqual([])
    expect(output.sections[0].html).toContain('<h1>Welcome, Business</h1>')
    expect(output.sections[0].html).not.toContain('<h3>')
  })

  it('rejects an otherwise shaped extra card that exceeds the selected-context projection', () => {
    const context = contexts.get(ids[0])
    const expected = hero(context)
    const item = { ...expected.items[0], id: 'course:demo-v2-web-js-basics', loId: 'course:demo-v2-web-js-basics' }
    expect(() => hero(context, {
      getHandlers: () => ({ ...getBlockDataHandlers(), [HERO]: () => ({
        status: 'ready', data: { ...expected, items: [...expected.items, item] }
      }) })
    })).toThrow('contradicts')
  })
})

describe('route-isolated optional planning and versioned composition', () => {
  it('keeps the mandatory contract renderable/nonrepeatable and unavailable to every planner', () => {
    expect(registry.getBlockByName(HERO)).toMatchObject({ plannerEligible: false, repeatable: false })
    expect(registry.getRenderableBlocks().some(item => item.name === HERO)).toBe(true)
    expect(registry.getPlannerEligibleBlocks().some(item => item.name === HERO)).toBe(false)
    expect(() => validateRenderingPlan({ schemaVersion: 1, blocks: [HERO, HERO] })).toThrow('non-repeatable')
  })

  it('sends only existing bounded signals and non-Hero names, with five optional slots and preserved provider order', async () => {
    const blocks = ['skills-development', 'cards', 'learning-stats', 'achievements', 'continue-learning']
    const generateContent = jest.fn().mockResolvedValue(JSON.stringify({ schemaVersion: 1, blocks }))
    const output = await buildMockLearnerPage({ learnerId: ids[0], dependencies: {
      loadContext: id => ({ statusCode: 200, body: contexts.get(id) }),
      plan: input => planMyHubBlocks(input, { createClient: () => ({ generateContent }) })
    } })
    const request = generateContent.mock.calls[0][0]
    const payload = JSON.parse(request.contents[0].parts[0].text)
    expect(Object.keys(payload).sort()).toEqual(['availableBlocks', 'learnerSignals'])
    expect(payload.availableBlocks).not.toContain('hero')
    expect(payload.availableBlocks).not.toContain(HERO)
    expect(request.generationConfig.responseSchema.properties.blocks.maxItems).toBe(5)
    expect(JSON.stringify(request)).not.toMatch(/personalized-hero-carousel|Welcome,|course:|learningProgram:|achievement:|Hero status|Slide ID/)
    expect(output.schemaVersion).toBe(2)
    expect(output.optionalPlan).toEqual({ schemaVersion: 1, blocks })
    expect(output.sections.map(section => section.block)).toEqual([HERO, ...blocks])
    expect(output.sections.map(section => section.planIndex)).toEqual([0, 1, 2, 3, 4, 5])
    expect(output.sections).toHaveLength(6)
  })

  it('preserves the general planner six-instance/legacy Hero contract and repeatable optional blocks', async () => {
    const generateContent = jest.fn().mockResolvedValue(JSON.stringify({ schemaVersion: 1, blocks: Array(6).fill('hero') }))
    expect((await planEdsBlocks({ learnerContext: contexts.get(ids[0]) }, {
      createClient: () => ({ generateContent })
    })).blocks).toHaveLength(6)
    expect(generateContent.mock.calls[0][0].generationConfig.responseSchema.properties.blocks.maxItems).toBe(6)
    expect((await page(ids[0], Array(5).fill('cards'))).sections).toHaveLength(6)
  })

  it.each([
    [HERO], ['hero'], ['unknown-block'], ['learning-spotlight'], ['recommended-learning'], Array(6).fill('cards')
  ].map(blocks => [blocks]))('rejects invalid, Hero or currently unavailable optional output %p without stripping it', async blocks => {
    await expect(page(ids[0], blocks)).rejects.toThrow()
  })

  it('rejects extra planner content and permits Hero-only only when no optional names are available', async () => {
    const available = resolveMyHubAvailability({ learnerContext: contexts.get(ids[0]) }).availableBlocks
    expect(() => validateMyHubPlan({ schemaVersion: 1, blocks: ['cards'], html: 'unapproved' }, available)).toThrow()
    expect(() => validateMyHubPlan({ schemaVersion: 1, blocks: [] }, available)).toThrow()
    const original = registry.getPlannerEligibleBlocks
    jest.spyOn(registry, 'getPlannerEligibleBlocks').mockImplementation(() => original().filter(item => item.name === 'hero'))
    const createClient = jest.fn(() => { throw new Error('No provider when the optional inventory is empty') })
    const output = await buildMockLearnerPage({ learnerId: ids[0], dependencies: {
      loadContext: id => ({ statusCode: 200, body: contexts.get(id) }),
      plan: input => planMyHubBlocks(input, { createClient })
    } })
    expect(output.optionalPlan.blocks).toEqual([])
    expect(output.sections.map(item => [item.planIndex, item.block])).toEqual([[0, HERO]])
    expect(createClient).not.toHaveBeenCalled()
  })

  it.each([
    output => { output.schemaVersion = 1 },
    output => { output.unapproved = true },
    output => { output.sections.shift() },
    output => { output.sections.reverse() },
    output => { output.sections.push(structuredClone(output.sections[0])) },
    output => { output.sections[1].planIndex = 0 },
    output => { output.optionalPlan.blocks[0] = 'hero' }
  ])('rejects malformed or ambiguous final metadata/index mapping', async mutate => {
    const output = await page()
    mutate(output)
    expect(() => validatePageComposition(output, resolveMyHubAvailability({
      learnerContext: contexts.get(ids[0])
    }).availableBlocks)).toThrow()
  })

  it('rejects malformed mandatory HTML at the existing source-bound rendering gate, not as an omission', async () => {
    await expect(buildMockLearnerPage({ learnerId: ids[0], dependencies: {
      loadContext: id => ({ statusCode: 200, body: contexts.get(id) }),
      plan: async () => ({ schemaVersion: 1, blocks: ['learning-stats'] }),
      render: input => renderEdsSections(input, { getRenderers: () => ({
        ...getBlockRenderers(), [HERO]: () => '<div class="personalized-hero-carousel"><script>Invalid controlled output</script></div>'
      }) })
    } })).rejects.toThrow()
  })
})
