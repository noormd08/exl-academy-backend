const { loadRoleContext } = require('../actions/mock-profile/context')
const { getPremiumHubData } = require('../actions/mock-learner-page/premium-hub')
const { buildLearningPathData, buildLearningStatsData } = require('../actions/eds-block-orchestrator/learning-handlers')
const { buildGuideRequest, resolveGuideResponse } = require('../actions/ai-content/complete-guide')
const { buildCompleteGuideEvents, streamCompleteGuideEvents } = require('../actions/ai-content/complete-guide-page')

const capabilities = [
  'suggestedCohortsPresentationV1', 'continueLearningPresentationV1',
  'recommendedLearningPresentationV1', 'learningPathPresentationV1'
]
const pairs = ['011', '012', '013', '014'].map(number => [`DEMO_USER_${number}`, `DEMO_USER_${number}_1`])
const selection = (block, tokens, presentation) => ({
  block, rows: tokens.map(value => [[{ type: 'token', value }]]),
  ...(presentation === undefined ? {} : { presentation })
})

describe('matched synthetic role learners', () => {
  it.each(pairs)('keeps %s and %s profile attributes equal and activity independent', (first, second) => {
    const a = loadRoleContext(first)
    const b = loadRoleContext(second)
    expect(b.profileContext).toEqual(a.profileContext)
    expect({ ...b.learnerContext.learner, id: first }).toEqual(a.learnerContext.learner)
    expect(b.learnerContext.activity.enrollments.every(item => item.learnerId === second)).toBe(true)
    expect(a.learnerContext.activity.enrollments.every(item => item.learnerId === first)).toBe(true)
    expect(b.learnerContext.activity.enrollments.map(({ loId, state, progressPercent }) => ({ loId, state, progressPercent })))
      .not.toEqual(a.learnerContext.activity.enrollments.map(({ loId, state, progressPercent }) => ({ loId, state, progressPercent })))

    const premium = getPremiumHubData(second)
    const program = b.learnerContext.activity.enrollments.find(item => item.loId === premium.cohort.id)
    expect(premium.cohort.progressPercent).toBe(program.progressPercent)
    expect(buildLearningPathData(b).status).toBe('ready')
    expect(buildLearningPathData(a).status).toBe('blocked')
    const lessons = premium.outline.curriculum.sections.flatMap(section => section.lessons)
    expect(lessons.map(item => item.loId)).toEqual(program.catalogItem.courseIds)
    for (const lesson of lessons) {
      const source = b.learnerContext.activity.enrollments.find(item => item.loId === lesson.loId)
      expect(lesson.progressPercent).toBe(source.progressPercent)
    }
    expect(buildLearningStatsData(b).data.items.find(item => item.metric === 'recorded-learning-hours').value).toBeNull()
  })

  it.each(pairs.flat())('only exposes eligible source-backed candidates for %s', id => {
    const context = loadRoleContext(id)
    const request = buildGuideRequest({ ...context, capabilities })
    const { courseDiscovery, started, paths } = request.promptInput.candidates
    const active = new Set(context.learnerContext.activity.enrollments.map(item => item.loId))
    expect(courseDiscovery.every(item =>
      !active.has(request.tokenMap.get(`recommended-learning:${item.token}`).loId))).toBe(true)
    expect(started.every(item => item.state === 'STARTED' && item.progressPercent > 0 && item.progressPercent < 100)).toBe(true)
    expect(request.cohortSelection.presentations).not.toContain('comparison-table')
    expect(paths.length).toBe(id.endsWith('_1') ? 1 : 0)
  })

  it('rejects invalid suffixes and cross-request candidate references', () => {
    expect(() => loadRoleContext('DEMO_USER_012_2')).toThrow('Unknown')
    const a = buildGuideRequest(loadRoleContext('DEMO_USER_012'))
    const b = buildGuideRequest(loadRoleContext('DEMO_USER_012_1'))
    expect(() => resolveGuideResponse(JSON.stringify(selection('recommended-learning',
      [a.promptInput.candidates.courseDiscovery[0].token])), b)).toThrow()
  })

  it.each(['buffered', 'streamed'])('reports validated selections and fallback in the %s response', async transport => {
    const createClient = () => {
      const response = request => {
        const candidates = JSON.parse(request.contents[0].parts[0].text).candidates
        return [
          selection('continue-learning', candidates.started.map(item => item.token), 'featured-progress'),
          selection('learning-path', [candidates.paths[0].token], 'compact-stepper')
        ].map(item => JSON.stringify(item)).join('\n===\n')
      }
      return {
        generateContent: async request => response(request),
        async * streamContent (request) { yield response(request) }
      }
    }
    const input = { learnerId: 'DEMO_USER_011_1', capabilities }
    const dependencies = { provider: { createClient } }
    const events = []
    if (transport === 'buffered') events.push(...await buildCompleteGuideEvents(input, dependencies))
    else for await (const event of streamCompleteGuideEvents(input, dependencies)) events.push(event)
    const decisions = events.at(-1).decisions
    expect(decisions).toContainEqual({
      block: 'continue-learning', status: 'selected', presentation: 'progress-grid',
      selectedCount: 1, fallbackApplied: true
    })
    expect(decisions).toContainEqual({
      block: 'learning-path', status: 'selected', presentation: 'compact-stepper',
      selectedCount: 1, fallbackApplied: false
    })
    expect(decisions).toContainEqual({
      block: 'recommended-learning', status: 'omitted', presentation: null,
      selectedCount: 0, fallbackApplied: false
    })
  })
})
