const { readFileSync } = require('node:fs')
const path = require('node:path')
const { loadRoleContext } = require('../actions/mock-profile/context')
const { buildCandidates } = require('../actions/ai-content/candidates')
const { generateAiContent, validateAiResponse } = require('../actions/ai-content/service')
const { buildAiContentPage } = require('../actions/ai-content/page')
const { getMockLearnerPage } = require('../actions/mock-learner-page/api')
const { buildProfileRecommendations } = require('../actions/mock-learner-page/history-interest')

const blockGuide = readFileSync(path.join(__dirname, '../docs/exl-academy-ai-block-guide.md'), 'utf8')

function provider (edit = value => value) {
  const requests = []
  return {
    requests,
    createClient: () => ({
      generateContent: async request => {
        requests.push(request)
        const input = JSON.parse(request.contents[0].parts[0].text)
        const role = request.systemInstruction.parts[0].text.match(/normalized role for this request is "([^"]+)"/)[1]
        const recommendations = input.candidates.discovery.slice(3, 5).map(item => ({
          ref: item.ref, explanation: { text: 'Explore this learning topic.', evidenceRefs: [item.evidenceRef] }
        }))
        const started = [...input.candidates.started].reverse()
        return JSON.stringify(edit({
          schemaVersion: 1,
          role,
          sections: [
            { block: 'recommended-learnings', variant: 'standard', items: recommendations, highlight: null },
            { block: 'continue-learning', variant: 'standard', items: started.map(({ ref }) => ({ ref })), highlight: started[0].ref },
            ...['suggested-cohorts', 'personalized-learning-paths'].map(block => ({
              block, variant: 'standard', items: [], highlight: null
            }))
          ]
        }, input))
      }
    })
  }
}

describe('synthetic AI content pilot', () => {
  it.each([
    ['DEMO_USER_011', 'business-user', 'daily product usage'],
    ['DEMO_USER_012', 'developer', 'implementation and integration'],
    ['DEMO_USER_013', 'administrator', 'configuration and operations'],
    ['DEMO_USER_014', 'business-leader', 'digital strategy and adoption']
  ])('uses the %s profile and role prompt in the provider request', async (id, role, framing) => {
    const input = loadRoleContext(id)
    const fake = provider()
    const result = await generateAiContent(input, fake)
    const request = fake.requests[0]
    expect(request.systemInstruction.parts[0].text).toContain(`normalized role for this request is "${role}"`)
    expect(request.systemInstruction.parts[0].text).toContain(blockGuide)
    expect(request.contents[0].parts[0].text).toContain(framing)
    expect(request.contents[0].parts[0].text).toContain(input.profileContext.productPreferences[0].product)
    const sent = JSON.parse(request.contents[0].parts[0].text).candidates.started
    expect(sent.map(item => item.progressPercent)).toEqual(input.learnerContext.activity.enrollments
      .filter(item => item.type === 'course' && item.state === 'STARTED').map(item => item.progressPercent))
    expect(sent.every(item => item.state === 'STARTED')).toBe(true)
    expect(result.recommendations).toHaveLength(2)
    expect(result.continuation.order).toHaveLength(2)
  })

  it('supplies a diverse eligible pool and excludes all recorded activity', () => {
    const { profileContext, learnerContext } = loadRoleContext('DEMO_USER_012')
    const candidates = buildCandidates(profileContext, learnerContext)
    const active = new Set(learnerContext.activity.enrollments.map(item => item.loId))
    expect(candidates.discovery.length).toBeGreaterThan(3)
    expect(candidates.discovery.length).toBeLessThanOrEqual(36)
    expect(candidates.discovery.every(item => !active.has(item.loId))).toBe(true)
    expect(candidates.discovery.every(item => item.loId.startsWith('course:demo-v2-'))).toBe(true)
    expect(candidates.started.map(item => item.loId).sort())
      .toEqual(learnerContext.activity.enrollments.filter(item => item.state === 'STARTED' && item.type === 'course')
        .map(item => item.loId).sort())
  })

  it('lets the provider select an item outside the legacy deterministic top three', async () => {
    const input = loadRoleContext('DEMO_USER_012')
    const oldIds = new Set(buildProfileRecommendations(input).recommendations.map(item => item.loId))
    const oldTitles = new Set(input.learnerContext.catalog.courses.filter(item => oldIds.has(item.id)).map(item => item.title))
    const fake = provider((value, request) => {
      const selected = request.candidates.discovery.find(item => !oldTitles.has(item.title))
      value.sections[0].items = [{
        ref: selected.ref, explanation: { text: 'Explore this learning topic.', evidenceRefs: [selected.evidenceRef] }
      }]
      return value
    })
    const result = await generateAiContent(input, fake)
    expect(oldIds.has(result.recommendations[0].loId)).toBe(false)
  })

  it('accepts ordinary generated wording containing numbers and learning terminology', async () => {
    const input = loadRoleContext('DEMO_USER_012')
    const fake = provider(value => {
      value.sections[0].items[0].explanation.text = 'Explore 3 ideas for completing your next learning goal.'
      return value
    })
    const result = await generateAiContent(input, fake)
    expect(result.recommendations[0].explanation.text)
      .toBe('Explore 3 ideas for completing your next learning goal.')
  })

  it('passes validated browser history as a separate interest signal without learner IDs', async () => {
    const input = loadRoleContext('DEMO_USER_012')
    const fake = provider()
    await generateAiContent({
      ...input,
      pageContextHistory: { schemaVersion: 1, pages: [{
        path: '/for-you', pageType: 'my-hub', visitedAt: new Date().toISOString(), source: 'browser-observed'
      }] }
    }, fake)
    const payload = JSON.parse(fake.requests[0].contents[0].parts[0].text)
    expect(payload.recentPages).toEqual([{ pageType: 'my-hub' }])
    expect(JSON.stringify(payload)).not.toContain('DEMO_USER_012')
  })

  it('renders selected canonical recommendations through the real v4 EDS stages inside v5', async () => {
    const fake = provider()
    const page = await buildAiContentPage({ learnerId: 'DEMO_USER_012', dependencies: { provider: fake } })
    expect(page.schemaVersion).toBe(5)
    expect(page.page.schemaVersion).toBe(4)
    expect(page.page.layoutPlan.blocks.slice(1, 3)).toEqual(['recommended-learnings', 'continue-learning'])
    const html = page.page.sections.find(section => section.block === 'recommended-learnings').html
    const { learnerContext } = loadRoleContext('DEMO_USER_012')
    for (const item of page.recommendations) {
      expect(html).toContain(learnerContext.catalog.courses.find(course => course.id === item.loId).title)
      expect(html).toContain(item.loId)
      expect(item.explanation.evidence).toHaveLength(1)
    }
  })

  it.each([
    ['DEMO_USER_011', 'business-user'],
    ['DEMO_USER_012', 'developer'],
    ['DEMO_USER_013', 'administrator'],
    ['DEMO_USER_014', 'business-leader']
  ])('builds the role page for %s without changing its activity facts', async (learnerId, role) => {
    const page = await buildAiContentPage({ learnerId, dependencies: { provider: provider() } })
    const context = loadRoleContext(learnerId).learnerContext
    const expected = context.activity.enrollments.filter(item => item.type === 'course' && item.state === 'STARTED')
    const continueHtml = page.page.sections.find(section => section.block === 'continue-learning').html
    expect(page.role).toBe(role)
    expect(context.learning.skills[0].proficiency).toBeNull()
    expect(context.learning.achievements).toHaveLength(1)
    expect(context.learning.certificates[0].type).toBe('SYNTHETIC_COMPLETION_RECORD')
    expect(page.continuation.order).toHaveLength(expected.length)
    for (const enrollment of expected) {
      expect(page.continuation.order).toContain(enrollment.loId)
      expect(continueHtml).toContain(String(enrollment.progressPercent))
    }
  })

  it('can select source-backed skills and achievements without model-authored facts', async () => {
    const fake = provider(value => {
      value.sections.push(...['skills-development', 'achievements'].map(block => ({
        block, variant: 'standard', items: [], highlight: null
      })))
      return value
    })

    const page = await buildAiContentPage({ learnerId: 'DEMO_USER_012', dependencies: { provider: fake } })
    const skills = page.page.sections.find(section => section.block === 'skills-development')
    const awards = page.page.sections.find(section => section.block === 'achievements')
    expect(skills.html).toContain('JavaScript')
    expect(awards.html).toContain('Demo award: JavaScript concepts')
    expect(awards.html).toContain('SYNTHETIC_COMPLETION_RECORD')
  })

  it('supports different role-driven compositions and content with an injected provider', async () => {
    const choices = {
      'business-user': 'skills-development',
      developer: 'achievements',
      administrator: 'explore-categories',
      'business-leader': 'learning-stats'
    }
    const results = []
    for (const id of ['DEMO_USER_011', 'DEMO_USER_012', 'DEMO_USER_013', 'DEMO_USER_014']) {
      const fake = provider(value => {
        value.sections.splice(1, 0, { block: choices[value.role], variant: 'standard', items: [], highlight: null })
        return value
      })
      results.push(await buildAiContentPage({ learnerId: id, dependencies: { provider: fake } }))
    }
    expect(new Set(results.map(page => page.page.layoutPlan.blocks.join(','))).size).toBe(4)
    expect(new Set(results.map(page => page.recommendations.map(item => item.loId).join(','))).size).toBeGreaterThan(1)
  })

  it('allows different preferences for the same role to change the available candidates', () => {
    const { profileContext, learnerContext } = loadRoleContext('DEMO_USER_012')
    const otherProfile = { ...profileContext, interests: ['Marketo'], learningInterests: ['campaigns'],
      productPreferences: [{ product: 'Marketo Engage', experienceLevel: 'Beginner' }] }
    const first = buildCandidates(profileContext, learnerContext).discovery.slice(0, 5).map(item => item.loId)
    const second = buildCandidates(otherProfile, learnerContext).discovery.slice(0, 5).map(item => item.loId)
    expect(first).not.toEqual(second)
  })

  it('passes same-role preference differences to the provider and accepts different selections', async () => {
    const first = loadRoleContext('DEMO_USER_012')
    const second = structuredClone(first)
    second.profileContext.interests = ['Marketo']
    second.profileContext.learningInterests = ['campaigns']
    second.profileContext.productPreferences = [{ product: 'Marketo Engage', experienceLevel: 'Beginner' }]
    const firstProvider = provider()
    const secondProvider = provider()
    const resultA = await generateAiContent(first, firstProvider)
    const resultB = await generateAiContent(second, secondProvider)
    expect(firstProvider.requests[0].contents[0].parts[0].text).toContain('Experience Manager')
    expect(secondProvider.requests[0].contents[0].parts[0].text).toContain('Marketo Engage')
    expect(resultA.recommendations.map(item => item.loId)).not.toEqual(resultB.recommendations.map(item => item.loId))
  })

  it('exposes an explicit v5 mode and rejects invalid model output at the real API adapter', async () => {
    const fake = provider()
    const result = await getMockLearnerPage('DEMO_USER_012', {
      mode: 'synthetic-ai-content', dependencies: { provider: fake }
    })
    expect(result.statusCode).toBe(200)
    expect(result.body.schemaVersion).toBe(5)
    const log = jest.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const bad = provider(value => { value.sections[0].items[0].ref = 'unknown'; return value })
      const failure = await getMockLearnerPage('DEMO_USER_012', {
        mode: 'synthetic-ai-content', dependencies: { provider: bad }
      })
      expect(failure.statusCode).toBe(502)
      expect(failure.body.error).toContain('invalid')
    } finally {
      log.mockRestore()
    }
  })

  it('uses the labelled Business User fallback in the actual provider request', async () => {
    const input = loadRoleContext('DEMO_USER_012')
    input.profileContext.role = 'business-user'
    input.profileContext.roleStatus = 'ambiguous'
    const fake = provider()
    await generateAiContent(input, fake)
    expect(fake.requests[0].systemInstruction.parts[0].text).toContain('normalized role for this request is "business-user"')
    expect(fake.requests[0].contents[0].parts[0].text).toContain('daily product usage')
  })

  it('allows two valid selections from the same pool without rewriting catalog facts', () => {
    const { profileContext, learnerContext } = loadRoleContext('DEMO_USER_012')
    const pool = buildCandidates(profileContext, learnerContext)
    const make = candidate => JSON.stringify({
      schemaVersion: 1, role: 'developer',
      sections: [
        { block: 'recommended-learnings', variant: 'standard', items: [{
          ref: candidate.ref, explanation: { text: 'Explore this learning topic.', evidenceRefs: [candidate.evidenceRef] }
        }], highlight: null },
        ...['suggested-cohorts', 'personalized-learning-paths'].map(block => ({
          block, variant: 'standard', items: [], highlight: null
        }))
      ]
    })
    const first = validateAiResponse(make(pool.discovery[0]), 'developer', [], pool)
    const second = validateAiResponse(make(pool.discovery[4]), 'developer', [], pool)
    expect(first.recommendations[0].loId).toBe(pool.discovery[0].loId)
    expect(second.recommendations[0].loId).toBe(pool.discovery[4].loId)
    expect(first.recommendations[0].loId).not.toBe(second.recommendations[0].loId)
    expect(learnerContext.catalog.courses.find(item => item.id === pool.discovery[4].loId).title)
      .toBe(pool.discovery[4].title)
  })

  it.each([
    value => { value.sections[0].items[1].ref = value.sections[0].items[0].ref },
    value => { value.sections[0].items[0].ref = 'course:other-learner' },
    (value, input) => { value.sections[0].items[0].ref = input.candidates.started[0].ref },
    value => { value.sections[0].variant = 'unknown' },
    value => { value.sections[0].items[0].progress = 80 },
    value => { value.sections[0].items[0].url = 'https://example.test' },
    value => { value.sections[0].items[0].explanation.evidenceRefs = ['ref:unknown'] },
    (value, input) => { value.sections[0].items[0].explanation.evidenceRefs = [input.candidates.discovery[0].evidenceRef] },
    value => { value.sections[1].items.pop() },
    value => { value.sections[0].items[0].explanation.text = '<img src=x>' },
    value => { value.sections[0].items[0].explanation.text = 'a'.repeat(201) }
  ])('rejects invalid provider output instead of repairing it', async mutate => {
    const input = loadRoleContext('DEMO_USER_011')
    const fake = provider((value, request) => { mutate(value, request); return value })
    await expect(generateAiContent(input, fake)).rejects.toThrow('Invalid EDS block plan')
  })

  it('rejects a response referencing a different request candidate pool', () => {
    const { profileContext, learnerContext } = loadRoleContext('DEMO_USER_012')
    const first = buildCandidates(profileContext, learnerContext)
    const second = buildCandidates(profileContext, learnerContext)
    const response = {
      schemaVersion: 1, role: 'developer',
      sections: [
        { block: 'recommended-learnings', variant: 'standard', items: [{
          ref: first.discovery[0].ref, explanation: { text: 'Explore this topic.', evidenceRefs: [first.discovery[0].evidenceRef] }
        }], highlight: null },
        ...['suggested-cohorts', 'personalized-learning-paths'].map(block => ({
          block, variant: 'standard', items: [], highlight: null
        }))
      ]
    }
    expect(() => validateAiResponse(JSON.stringify(response), 'developer', [], second)).toThrow()
  })
})
