const fs = require('node:fs')
const registry = require('../actions/eds-block-registry/registry')
const { resolveBlockAvailability } = require('../actions/eds-block-planner/availability')
const { planEdsBlocks, planMyHubBlocks } = require('../actions/eds-block-planner/service')
const { PERSONALIZED_HERO } = require('../actions/shared/learning-blocks')
const { getMockLearnerContext } = require('../actions/mock-learner-context/api')
const { buildMockLearnerContext } = require('../actions/mock-learner-context/service')
const { buildMockLearnerPage } = require('../actions/mock-learner-page/service')
const { buildEdsBlockData } = require('../actions/eds-block-orchestrator/service')
const learners = require('../mocks/learners.mock.json')
const learnerActivity = require('../mocks/learner-activity.mock.json')
const catalog = require('../mocks/for-you-catalog.v2.mock.json')

const IDS = learners.learners.map(learner => learner.id)
const contexts = new Map()
const output = blocks => JSON.stringify({ schemaVersion: 1, blocks })
const contextFor = (id = IDS[0]) => structuredClone(contexts.get(id))
const sources = (id, learningProgramId) => ({
  schemaVersion: 1, demoOnly: true, source: 'controlled-integration-test', learnerId: id,
  feature: { kind: 'course', loId: 'course:demo-v2-web-react-components' },
  recommendations: [{ kind: 'course', loId: 'course:demo-v2-web-react-components' }],
  ...(learningProgramId === undefined ? {} : { learningProgramId })
})

beforeAll(() => {
  IDS.forEach(id => {
    const result = getMockLearnerContext(id)
    if (result.statusCode !== 200) throw new Error('Approved synthetic context unavailable.')
    contexts.set(id, result.body)
  })
})
afterEach(() => jest.restoreAllMocks())

describe('backend-owned planner availability', () => {
  it.each(IDS)('derives ready names and precise omissions from real sources for %s', id => {
    const learnerContext = contextFor(id)
    const before = structuredClone(learnerContext)
    const read = jest.spyOn(fs, 'readFileSync').mockImplementation(() => { throw new Error('No availability fixture I/O') })
    const fetch = jest.spyOn(global, 'fetch').mockImplementation(() => { throw new Error('No availability network') })
    const resolved = resolveBlockAvailability({ learnerContext })
    const has = name => resolved.availableBlocks.includes(name)
    expect(resolved.availability).toHaveLength(registry.getPlannerEligibleBlocks().length)
    expect(resolved.availableBlocks).toEqual(resolved.availability.filter(item => item.status === 'ready').map(item => item.block))
    expect(has('continue-learning')).toBe(learnerContext.activity.enrollments.some(item => item.type === 'course' && item.state === 'STARTED'))
    expect(has('achievements')).toBe(learnerContext.learning.achievements.length > 0)
    expect(has('learning-path')).toBe(id !== 'DEMO_USER_001' && id !== 'DEMO_USER_010')
    expect(has('skills-development')).toBe(true)
    expect(has('explore-categories')).toBe(true)
    expect(has('learning-stats')).toBe(true)
    expect(resolved.availability).toContainEqual({
      block: 'learning-spotlight', status: 'blocked', reason: 'feature_selection_unavailable'
    })
    expect(resolved.availability).toContainEqual({
      block: 'recommended-learning', status: 'blocked', reason: 'recommendation_selection_unavailable'
    })
    expect(learnerContext).toEqual(before)
    expect(read).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('uses data, not a learner-ID composition table, and keeps null metrics available', () => {
    const learnerContext = contextFor('DEMO_USER_008')
    const original = resolveBlockAvailability({ learnerContext })
    const rename = value => {
      if (value === 'DEMO_USER_008') return 'DEMO_USER_099'
      if (Array.isArray(value)) return value.map(rename)
      if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, rename(item)]))
      return value
    }
    expect(resolveBlockAvailability({ learnerContext: rename(learnerContext) })).toEqual(original)
    expect(original.availableBlocks).toContain('learning-stats')
    expect(original.learnerSignals.skillEvidence.assessmentBacked).toBe(false)
    const stats = buildEdsBlockData({ learnerContext, blockPlan: { schemaVersion: 1, blocks: ['learning-stats'] } })
    expect(stats.sections[0].data.items.find(item => item.metric === 'active-programs').value).toBeNull()
    expect(stats.sections[0].data.items.find(item => item.metric === 'recorded-learning-hours').value).toBeNull()
  })

  it('requires explicit multi-program disambiguation and never promotes preview selections into providers', () => {
    const learnerContext = contextFor()
    const unresolved = resolveBlockAvailability({ learnerContext, blockSources: sources(IDS[0]) })
    expect(unresolved.availableBlocks).not.toContain('learning-path')
    const selected = resolveBlockAvailability({
      learnerContext, blockSources: sources(IDS[0], 'learningProgram:demo-v2-web')
    })
    expect(selected.availableBlocks).toContain('learning-path')
    expect(selected.availableBlocks).not.toContain('learning-spotlight')
    expect(selected.availableBlocks).not.toContain('recommended-learning')
    const legacy = resolveBlockAvailability({ learnerContext, blockSources: sources(IDS[0], 'learningProgram:170593') })
    expect(legacy.availability).toContainEqual({
      block: 'learning-path', status: 'blocked', reason: 'program_membership_unavailable'
    })
  })

  it('distinguishes known empty baseline activity from unavailable evidence and approved taxonomy', () => {
    const learnerContext = buildMockLearnerContext({ learnerId: 'DEMO_USER_002', learners, learnerActivity, catalog })
    const result = resolveBlockAvailability({ learnerContext })
    expect(result.availability).toEqual(expect.arrayContaining([
      { block: 'cards', status: 'empty', reason: 'no_learner_activity' },
      { block: 'continue-learning', status: 'empty', reason: 'no_started_courses' },
      { block: 'skills-development', status: 'blocked', reason: 'skill_evidence_unavailable' },
      { block: 'achievements', status: 'blocked', reason: 'achievement_evidence_unavailable' }
    ]))
    expect(result.learnerSignals.latestActivityDate).toBeNull()
    learnerContext.catalog.courses.forEach(course => { delete course.category })
    learnerContext.activity.enrollments.forEach(enrollment => { delete enrollment.catalogItem.category })
    expect(resolveBlockAvailability({ learnerContext }).availability).toContainEqual({
      block: 'explore-categories', status: 'blocked', reason: 'category_taxonomy_unavailable'
    })
  })

  it.each([
    context => { context.activity.enrollments[0].progressPercent = 100 },
    context => { context.learning.skills[0].evidence[0].type = 'INFERRED' },
    context => { context.learning.history[0].learnerId = 'DEMO_USER_002' },
    context => { context.learning.history[0].occurredAt = '2026-02-30T00:00:00.000Z' },
    context => { context.learning.history[0].occurredAt = '2027-01-01T00:00:00.000Z' },
    context => { context.learning.skills[0].label = 'course:private-content' }
  ])('rejects malformed or contradictory data before initializing Gemini %#', async change => {
    const learnerContext = contextFor()
    change(learnerContext)
    const createClient = jest.fn()
    await expect(planEdsBlocks({ learnerContext }, { createClient })).rejects.toThrow()
    expect(createClient).not.toHaveBeenCalled()
  })
})

describe('availability-filtered Gemini composition', () => {
  it('rejects empty Cards from the original Business history instead of sending a success-shaped empty plan', async () => {
    const learnerContext = buildMockLearnerContext({ learnerId: 'DEMO_USER_002', learners, learnerActivity, catalog })
    const generateContent = jest.fn().mockResolvedValue(output(['cards']))
    await expect(planEdsBlocks({ learnerContext }, { createClient: () => ({ generateContent }) }))
      .rejects.toMatchObject({ code: 'EDS_PLAN_INVALID', message: expect.stringContaining('not currently available') })
    expect(JSON.parse(generateContent.mock.calls[0][0].contents[0].parts[0].text).availableBlocks).not.toContain('cards')
  })

  it.each(IDS)('passes bounded selected-only signals, validates order and renders actual backend content for %s', async id => {
    const learnerContext = contextFor(id)
    const resolved = resolveBlockAvailability({ learnerContext })
    const blocks = ['achievements', 'continue-learning', 'learning-path', 'skills-development', 'learning-stats', 'explore-categories']
      .filter(name => resolved.availableBlocks.includes(name)).reverse().slice(0, 5)
    const generateContent = jest.fn().mockResolvedValue(output(blocks))
    const result = await buildMockLearnerPage({
      learnerId: id,
      dependencies: { plan: input => planMyHubBlocks(input, { createClient: () => ({ generateContent }) }) }
    })
    const request = generateContent.mock.calls[0][0]
    const message = JSON.parse(request.contents[0].parts[0].text)
    expect(Object.keys(message)).toEqual(['learnerSignals', 'availableBlocks'])
    expect(message.availableBlocks).toEqual(resolved.availableBlocks.filter(name => name !== 'hero'))
    expect(message.learnerSignals).toEqual(resolved.learnerSignals)
    const summaryKeys = ['demoOnly', 'source', 'personaId', 'jobRole', 'interests', 'activityCounts',
      ...(learnerContext.learner.skills ? ['simulatedSkills'] : []), 'learningGoalThemes', 'skillEvidence', 'latestActivityDate']
    expect(Object.keys(message.learnerSignals).sort()).toEqual(summaryKeys.sort())
    expect(JSON.stringify(request)).not.toMatch(/DEMO_USER_|course:|learningProgram:|goal:|assessment:|session:|certificate:|achievement:|catalogItem|courseIds|<div|<img|access_token/)
    expect(Buffer.byteLength(JSON.stringify(request))).toBeLessThan(12 * 1024)
    expect(request.generationConfig.responseSchema.properties.blocks.items.enum).toEqual(message.availableBlocks)
    const inventory = JSON.parse(request.systemInstruction.parts[1].text.split('\n')[1])
    expect(inventory.map(item => item.name)).toEqual(message.availableBlocks)
    expect(inventory.find(item => item.name === 'skills-development').description).toContain('assessment evidence')
    expect(request.systemInstruction.parts[0].text).toContain('no block is mandatory or required first')
    expect(request.systemInstruction.parts[0].text).toContain('Fewer than five')
    expect(result.sections.map(section => section.block)).toEqual([PERSONALIZED_HERO, ...blocks])
    expect(result.optionalPlan.blocks).toEqual(blocks)
    expect(result.omittedSections).toEqual([])
  })

  it.each([
    ['DEMO_USER_001', 'learning-path'],
    ['DEMO_USER_003', 'continue-learning'],
    ['DEMO_USER_010', 'achievements'],
    ['DEMO_USER_004', 'learning-spotlight'],
    ['DEMO_USER_004', 'recommended-learning']
  ])('rejects statically approved but unavailable %s / %s without substitution', async (id, block) => {
    const generateContent = jest.fn().mockResolvedValue(output([block]))
    await expect(planEdsBlocks({ learnerContext: contextFor(id) }, { createClient: () => ({ generateContent }) }))
      .rejects.toMatchObject({ code: 'EDS_PLAN_INVALID', message: expect.stringContaining('not currently available') })
    expect(generateContent).toHaveBeenCalledTimes(1)
  })

  it('passes the same trusted program selection into planning and backend rendering without exposing its ID', async () => {
    const blockSources = sources(IDS[0], 'learningProgram:demo-v2-web')
    const generateContent = jest.fn().mockResolvedValue(output(['learning-path']))
    const result = await buildMockLearnerPage({
      learnerId: IDS[0],
      dependencies: { blockSources, plan: input => planMyHubBlocks(input, { createClient: () => ({ generateContent }) }) }
    })
    const path = result.sections.find(section => section.block === 'learning-path')
    expect(path.html).toContain('57.5')
    expect(path.html).toContain('learningProgram:demo-v2-web')
    expect(JSON.stringify(generateContent.mock.calls[0][0])).not.toContain('learningProgram:demo-v2-web')
    expect(result.omittedSections).toEqual([])
  })
})
