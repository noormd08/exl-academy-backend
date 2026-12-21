const { loadRoleContext } = require('../actions/mock-profile/context')
const { loadDetailData } = require('../actions/mock-detail-pages/api')
const { eligibleCohortIds } = require('../actions/mock-profile/cohort-activity')
const { buildCandidates } = require('../actions/ai-content/candidates')
const { buildGuideRequest, resolveGuideSection } = require('../actions/ai-content/complete-guide')
const { buildCompleteGuideEvents, streamCompleteGuideEvents } = require('../actions/ai-content/complete-guide-page')
const { validateCollectionData, RECOMMENDED_LEARNINGS } = require('../actions/shared/learning-collections')

const learnerId = 'DEMO_USER_012'
const roleContext = loadRoleContext(learnerId)
const details = loadDetailData()
const inventory = (overrides = {}) => ({
  schemaVersion: 1,
  demoOnly: true,
  source: 'synthetic-cohort-activity',
  learners: [{
    learnerId, enrolledCohortIds: [], startedCohortIds: [], completedCohortIds: [],
    inventoryComplete: true, ...overrides
  }]
})
const request = value => JSON.parse(value.request.contents[0].parts[0].text)
const context = cohortInventory => buildGuideRequest(roleContext, { cohortInventory })
const row = value => [[{ type: 'token', value }]]

function provider (select, cohortInventory = inventory()) {
  return {
    cohortInventory,
    createClient: () => ({
      guideOutputFormat: 'structured',
      generateContent: async input => JSON.stringify({
        sections: select(JSON.parse(input.contents[0].parts[0].text))
      })
    })
  }
}

describe('mixed guide recommendations', () => {
  it('fails closed for missing or incomplete cohort activity without changing Suggested Cohorts', () => {
    const incomplete = context(inventory({
      inventoryComplete: false, enrolledCohortIds: null, startedCohortIds: null, completedCohortIds: null
    }))
    const missing = context({ ...inventory(), learners: [] })
    for (const value of [incomplete, missing, context()]) {
      expect(request(value).candidates.discovery.some(item => item.kind === 'cohort')).toBe(false)
      expect(request(value).candidates.cohorts.length).toBeGreaterThan(0)
    }
  })

  it('excludes each recorded cohort state, validates activity and hides cohort IDs from the AI', () => {
    const activity = inventory({
      enrolledCohortIds: ['168937'], startedCohortIds: ['168938'], completedCohortIds: ['168939']
    })
    const guide = context(activity)
    const projections = request(guide).candidates.discovery.filter(item => item.kind === 'cohort')
    const resolved = projections.map(item =>
      resolveGuideSection({ block: 'recommended-learnings', rows: [row(item.token)] }, guide).items[0].item.id)
    expect(resolved.length).toBeGreaterThan(0)
    expect(resolved).not.toEqual(expect.arrayContaining(['168937', '168938', '168939']))
    for (const candidate of projections) {
      expect(candidate).not.toHaveProperty('id')
      expect(candidate).not.toHaveProperty('loId')
    }
    expect(() => eligibleCohortIds(learnerId, details, inventory({ enrolledCohortIds: ['999999'] }))).toThrow()
    expect(() => eligibleCohortIds(learnerId, details, inventory({
      startedCohortIds: ['168938'], enrolledCohortIds: ['168938']
    }))).toThrow()
    expect(() => eligibleCohortIds(learnerId, details, inventory({ completedCohortIds: null }))).toThrow()
  })

  it('rejects unknown, cross-request and cross-block cohort references', () => {
    const first = context(inventory())
    const second = context(inventory())
    const candidate = request(first).candidates.discovery.find(item => item.kind === 'cohort')
    for (const [guide, token, block] of [
      [second, candidate.token, 'recommended-learnings'],
      [first, '{{candidate:invalid}}', 'recommended-learnings'],
      [first, candidate.token, 'suggested-cohorts']
    ]) {
      expect(() => resolveGuideSection({ block, rows: [row(token)] }, guide)).toThrow()
    }
  })

  it('uses each learner’s own complete inventory and rejects tokens from another learner', () => {
    const activity = inventory({ enrolledCohortIds: ['168937'] })
    activity.learners.push({
      learnerId: 'DEMO_USER_013', enrolledCohortIds: ['168938'], startedCohortIds: [],
      completedCohortIds: [], inventoryComplete: true
    })
    const first = context(activity)
    const second = buildGuideRequest(loadRoleContext('DEMO_USER_013'), { cohortInventory: activity })
    expect(first.eligibleRecommendationCohorts.has('168937')).toBe(false)
    expect(first.eligibleRecommendationCohorts.has('168938')).toBe(true)
    expect(second.eligibleRecommendationCohorts.has('168937')).toBe(true)
    expect(second.eligibleRecommendationCohorts.has('168938')).toBe(false)
    const token = request(first).candidates.discovery.find(item => item.kind === 'cohort').token
    expect(() => resolveGuideSection({ block: 'recommended-learnings', rows: [row(token)] }, second)).toThrow()
  })

  it.each(['On-Demand', 'VILT'])('preserves selected %s course format and excludes course activity', async format => {
    const guide = context(inventory())
    const candidates = request(guide).candidates.discovery
    const selected = candidates.find(item => item.kind === 'course' && item.deliveryFormat === format)
    expect(selected).toBeDefined()
    for (const activity of roleContext.learnerContext.activity.enrollments) {
      expect(candidates.some(item => item.title === activity.catalogItem.title)).toBe(false)
    }
    const events = await buildCompleteGuideEvents({ learnerId }, {
      provider: provider(input => [{
        block: 'recommended-learnings',
        tokens: [input.candidates.discovery.find(item => item.title === selected.title).token]
      }])
    })
    expect(events[1].html).toContain(`<strong>Learning format:</strong> ${format}`)
  })

  it.each(['ENROLLED', 'STARTED', 'COMPLETED'])('excludes a course with %s activity', state => {
    const learner = structuredClone(roleContext.learnerContext)
    const selected = buildCandidates(roleContext.profileContext, learner).discovery[0]
    learner.activity.enrollments.push({
      loId: selected.loId, type: 'course', state,
      progressPercent: state === 'ENROLLED' ? 0 : state === 'STARTED' ? 50 : 100,
      catalogItem: learner.catalog.courses.find(item => item.id === selected.loId)
    })
    expect(buildCandidates(roleContext.profileContext, learner).discovery
      .some(item => item.loId === selected.loId)).toBe(false)
  })

  it('renders a cohort-only recommendation without inserting Suggested Cohorts', async () => {
    const events = await buildCompleteGuideEvents({ learnerId }, {
      provider: provider(input => [{
        block: 'recommended-learnings',
        tokens: [input.candidates.discovery.find(item => item.kind === 'cohort').token]
      }])
    })
    expect(events.map(event => event.block).filter(Boolean))
      .toEqual(['personalized-hero-carousel', 'recommended-learnings'])
    expect(events[1].html).toContain('href="/cohort/168937"')
  })

  it('rejects duplicate cohort tokens in a recommendation', async () => {
    await expect(buildCompleteGuideEvents({ learnerId }, {
      provider: provider(input => {
        const token = input.candidates.discovery.find(item => item.kind === 'cohort').token
        return [{ block: 'recommended-learnings', tokens: [token, token] }]
      })
    })).rejects.toThrow('Invalid or duplicate guide item.')
  })

  it('renders selected mixed records in order with source-backed cohort destination and schedule', async () => {
    const events = await buildCompleteGuideEvents({ learnerId }, {
      provider: provider(input => {
        const items = input.candidates.discovery
        return [{
          block: 'recommended-learnings',
          tokens: [
            items.find(item => item.deliveryFormat === 'VILT').token,
            items.find(item => item.kind === 'cohort').token,
            items.find(item => item.deliveryFormat === 'On-Demand').token
          ]
        }]
      })
    })
    const html = events[1].html
    expect(html.indexOf('VILT')).toBeLessThan(html.indexOf('cohort:168937'))
    expect(html.indexOf('cohort:168937')).toBeLessThan(html.indexOf('On-Demand'))
    expect(html).toContain('href="/cohort/168937"')
    expect(html).toContain(details.cohorts.get('168937').startDate)
    expect(html).toContain(details.cohorts.get('168937').endDate)
    expect(events.at(-1).type).toBe('done')
  })

  it('supports a cohort card with absent optional metadata but rejects unsafe destinations', () => {
    const item = {
      kind: 'cohort', loId: 'cohort:168937', title: 'Synthetic cohort', cohortStatus: 'UPCOMING',
      action: { href: '/cohort/168937', label: 'View cohort' }
    }
    const data = {
      heading: 'Recommended Learnings',
      notice: 'Catalog suggestions based on available profile or browsing signals; not enrollments.',
      items: [item]
    }
    expect(() => validateCollectionData(RECOMMENDED_LEARNINGS, data)).not.toThrow()
    item.action.href = '/cohort/168938'
    expect(() => validateCollectionData(RECOMMENDED_LEARNINGS, data)).toThrow()
  })

  it.each([false, true])('rejects a cohort repeated across sections (reverse=%s)', async reverse => {
    const select = input => {
      const cohort = input.candidates.discovery.find(item => item.kind === 'cohort')
      const suggested = input.candidates.cohorts.find(item => item.title === cohort.title)
      const sections = [
        { block: 'recommended-learnings', tokens: [cohort.token] },
        { block: 'suggested-cohorts', tokens: [suggested.token] }
      ]
      return reverse ? sections.reverse() : sections
    }
    await expect(buildCompleteGuideEvents({ learnerId }, { provider: provider(select) }))
      .rejects.toThrow('A cohort cannot be selected in both recommendation sections.')
  })

  it('does not complete a stream that repeats a cohort across sections', async () => {
    const events = []
    const client = {
      guideOutputFormat: 'structured',
      async * streamContent (input) {
        const candidates = JSON.parse(input.contents[0].parts[0].text).candidates
        const cohort = candidates.discovery.find(item => item.kind === 'cohort')
        const suggested = candidates.cohorts.find(item => item.title === cohort.title)
        yield JSON.stringify({ sections: [
          { block: 'recommended-learnings', tokens: [cohort.token] },
          { block: 'suggested-cohorts', tokens: [suggested.token] }
        ] })
      }
    }
    await expect((async () => {
      for await (const event of streamCompleteGuideEvents({ learnerId }, {
        provider: { cohortInventory: inventory(), createClient: () => client }
      })) events.push(event)
    })()).rejects.toThrow('A cohort cannot be selected in both recommendation sections.')
    expect(events.some(event => event.type === 'done')).toBe(false)
  })
})
