const fixtures = require('../mocks/role-profiles.mock.json')
const { normalizeMockProfile } = require('../actions/mock-profile/service')
const { resolveRolePrompt } = require('../actions/mock-profile/prompts')

describe('synthetic role profiles', () => {
  it('resolves four matched profile pairs with explicit mock-only product levels', () => {
    expect(fixtures.demoOnly).toBe(true)
    expect(fixtures.source).toBe('synthetic-demo')
    expect(new Set(fixtures.profiles.map(profile => profile.learnerId)).size).toBe(8)
    expect(fixtures.profiles.map(({ response }) => normalizeMockProfile(response).role))
      .toEqual([
        'business-user', 'developer', 'administrator', 'business-leader',
        'business-user', 'developer', 'administrator', 'business-leader'
      ])
    expect(fixtures.profiles.every(({ response }) => normalizeMockProfile(response).productPreferences.length)).toBe(true)
  })

  it('marks a missing or ambiguous persona and uses the agreed fallback', () => {
    const response = structuredClone(fixtures.profiles[0].response)
    response.data.role = ['User']
    expect(normalizeMockProfile(response)).toMatchObject({ role: 'business-user', roleStatus: 'missing' })
    response.data.role = ['User', 'Developer', 'Administrator']
    expect(normalizeMockProfile(response)).toMatchObject({ role: 'business-user', roleStatus: 'ambiguous' })
    response.data.role = ['User', 'Developer', 'Developer']
    expect(normalizeMockProfile(response)).toMatchObject({ role: 'developer', roleStatus: 'resolved' })
  })

  it('does not turn access, general levels or product context into interests or product levels', () => {
    const response = { data: { role: ['User', 'Developer'], entitlements: ['Marketing Cloud'],
      projectedProductContext: ['context'], level: ['Beginner'] }, error: null,
    links: [{ uri: '/api', rel: 'collection' }], status: 200 }
    expect(normalizeMockProfile(response)).toMatchObject({
      role: 'developer', interests: [], industryInterests: [], learningInterests: [],
      level: ['Beginner'], productPreferences: []
    })
  })

  it('preserves explicit interests and empty interest categories in an API-shaped response', () => {
    const response = { data: { role: ['User', 'Developer'], interests: ['Experience Manager'],
      industryInterests: [], learningInterests: [] }, error: null,
    links: [{ uri: '/api', rel: 'collection' }], status: 200 }
    expect(normalizeMockProfile(response)).toMatchObject({
      role: 'developer', interests: ['Experience Manager'], industryInterests: [], learningInterests: []
    })
  })

  it('rejects invalid envelopes and malformed explicit preferences', () => {
    const response = structuredClone(fixtures.profiles[0].response)
    response.data.productPreferences[0].experienceLevel = 'Expert'
    expect(() => normalizeMockProfile(response)).toThrow()
    response.status = 500
    expect(() => normalizeMockProfile(response)).toThrow()
  })

  it.each([
    [0, 'business-user', 'daily product usage'],
    [1, 'developer', 'implementation and integration'],
    [2, 'administrator', 'configuration and operations'],
    [3, 'business-leader', 'digital strategy and adoption']
  ])('selects a distinct backend-owned role prompt and includes actual preferences', (index, role, framing) => {
    const profile = normalizeMockProfile(fixtures.profiles[index].response)
    const result = resolveRolePrompt(profile, { learningContext: { started: 1 }, userQuery: 'Learn more' })
    expect(result.promptId).toBe(role)
    expect(result.roleQuery).toContain(framing)
    expect(result.roleQuery).toContain(profile.productPreferences[0].product)
    expect(result.roleQuery).toContain(profile.interests[0])
    expect(result.roleQuery).not.toContain('Learn more')
    expect(result.userQuery).toBe('Learn more')
  })
})
