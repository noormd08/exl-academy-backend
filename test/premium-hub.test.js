const { Readable } = require('node:stream')
const { EventEmitter } = require('node:events')
const { getPremiumHubData, personalizePremiumWelcome, welcomeRequest } = require('../actions/mock-learner-page/premium-hub')
const { getMockLearnerContext } = require('../actions/mock-learner-context/api')
const { createServer } = require('../scripts/mock-for-you')
const scenarios = require('../mocks/premium-hub.mock.json')
const { loadPremiumHubScenario } = require('../actions/mock-learner-page/premium-hub-scenarios')

describe('Premium My Hub reconstruction source adapter', () => {
  it('keeps the original Developer program progress and uses explicit practice mappings without launch permissions', () => {
    const data = getPremiumHubData('DEMO_USER_001')
    const context = getMockLearnerContext('DEMO_USER_001').body
    const enrollment = context.activity.enrollments.find(item => item.loId === data.cohort.id)
    expect(data.demoOnly).toBe(true)
    expect(data.cohort.progressPercent).toBe(enrollment.progressPercent)
    expect(data.outline.status).toBe('ready')
    expect(data.outline.binding.learnerId).toBe(data.learnerId)
    expect(data.outline.curriculum.sections).toHaveLength(4)
    const lesson = data.outline.curriculum.sections[0].lessons[0]
    expect(lesson.action).toBeNull()
    expect(lesson.modules).toHaveLength(1)
    expect(lesson.modules[0]).toMatchObject({ access: 'NOT_AVAILABLE', action: null })
    expect(data.sandbox).toMatchObject({ canAccess: false, href: null })
    expect(JSON.stringify(data)).not.toMatch(/cp_oauth_jwt|signedUrl/)
  })

  it.each(['DEMO_USER_011', 'DEMO_USER_012', 'DEMO_USER_013', 'DEMO_USER_014'])(
    'generates role- and activity-aware welcome copy for %s', async id => {
      const { learnerContext, profileContext } = loadPremiumHubScenario(id)
      const before = JSON.stringify(learnerContext)
      const data = getPremiumHubData(id)
      expect(data.outline.status).toBe('ready')
      expect(data.learner.name).toBe(scenarios.learners.find(item => item.learnerId === id).name)
      expect(data.profileRole).toBe(profileContext.role)
      const request = welcomeRequest(id)
      const input = JSON.parse(request.contents[0].parts[0].text)
      expect(input.role).toBe(profileContext.role)
      expect(input.interests).toEqual(profileContext.interests)
      expect(input.currentLearning).toEqual(expect.arrayContaining(learnerContext.activity.enrollments.map(item => ({
        type: item.type === 'learningProgram' ? 'program' : 'course',
        title: item.catalogItem.title.replace(/^Demo(?: Program)?:\s*/i, ''),
        state: item.state,
        progressPercent: item.progressPercent
      }))))
      expect(JSON.stringify(input)).not.toMatch(/DEMO_USER_|Demo:/i)
      const generatedText = `Build on your ${profileContext.role} interests by exploring ${profileContext.interests[0]} in your next learning step.`
      const generateContent = jest.fn(async () => JSON.stringify({ text: generatedText }))
      await expect(personalizePremiumWelcome(id, {
        createClient: () => ({ generateContent })
      })).resolves.toEqual({ status: 'personalized', text: generatedText })
      expect(generateContent).toHaveBeenCalledTimes(1)
      expect(JSON.stringify(loadPremiumHubScenario(id).learnerContext)).toBe(before)
    }
  )

  it.each([
    ['DEMO_USER_001', 'Alex Morgan', 57.5, 'STARTED'],
    ['DEMO_USER_011', 'Priya Shah', 23.33, 'STARTED'],
    ['DEMO_USER_012', 'Jordan Lee', 48.33, 'STARTED'],
    ['DEMO_USER_013', 'Morgan Chen', 66.67, 'STARTED'],
    ['DEMO_USER_014', 'Taylor Reed', 100, 'COMPLETED']
  ])('provides complete independently bound blocks for %s', (id, name, progress, state) => {
    const data = getPremiumHubData(id)
    const { learnerContext, outline, scenario } = loadPremiumHubScenario(id)
    const courses = outline.curriculum.sections.flatMap(section => section.lessons)
    const program = learnerContext.catalog.learningPrograms.find(item => item.id === scenario.programId)
    expect(data.learner).toEqual({ id, name })
    expect(data.cohort).toMatchObject({ id: program.id, sourceStatus: state, progressPercent: progress })
    expect(outline.binding.learnerId).toBe(id)
    expect(outline.curriculum.sectionKind).toBe('week')
    expect(outline.curriculum.sections).toHaveLength(4)
    expect(courses.map(item => item.loId)).toEqual(program.courseIds)
    for (const course of courses) {
      expect(course.title).toBe(learnerContext.catalog.courses.find(item => item.id === course.loId).title)
      expect(course.modules.length).toBeGreaterThan(0)
      expect(course.modules.every(module => module.id.includes(id) && module.action === null)).toBe(true)
    }
    expect(data.discussions.items).toHaveLength(2)
    expect(data.discussions.items.every(item => item.author === name && item.description.startsWith('Fictional'))).toBe(true)
    expect(data.resources.items).toHaveLength(2)
    expect(data.resources.items.every(item => item.href.startsWith('/mocks/') && item.download)).toBe(true)
    expect(data.sandbox.href).toBe(data.sandbox.canAccess ? '/drafts/premium-sandbox.html' : null)
  })

  it.each([
    ['provenance', value => { value.demoOnly = false }],
    ['duplicate learner', value => { value.learners[1].learnerId = value.learners[0].learnerId }],
    ['duplicate name', value => { value.learners[1].name = value.learners[0].name }],
    ['unknown program', value => { value.learners[1].programId = 'learningProgram:missing' }],
    ['foreign course', value => { value.learners[1].courses[0].loId = value.learners[0].courses[0].loId }],
    ['missing member', value => { value.learners[1].courses.pop() }],
    ['unknown week', value => { value.learners[1].courses[0].week = 10 }],
    ['contradictory week progress', value => { value.learners[1].weeks[0].progressPercent = 0 }],
    ['invalid module progress', value => { value.learners[1].courses[0].modules[0].progressPercent = 101 }],
    ['protected resource', value => { value.learners[1].resources[0].href = 'https://example.com/file?token=private' }],
    ['real sandbox URL', value => { value.learners[2].sandbox.href = 'https://example.com/admin' }],
    ['unavailable access', value => { value.learners[1].sandbox.canAccess = true }]
  ])('rejects invalid scenario data: %s', (label, mutate) => {
    const invalid = structuredClone(scenarios)
    mutate(invalid)
    expect(() => loadPremiumHubScenario('DEMO_USER_001', invalid)).toThrow()
  })

  it('uses existing learner interests even when there is no separate ExL profile', () => {
    const context = getMockLearnerContext('DEMO_USER_001').body
    const request = welcomeRequest('DEMO_USER_001')
    const input = JSON.parse(request.contents[0].parts[0].text)
    expect(input.role).toBe(context.learner.jobRole)
    expect(input.interests).toEqual(context.learner.interests)
    expect(input.currentLearning.length).toBeGreaterThan(0)
    expect(JSON.stringify(input)).not.toMatch(/DEMO_USER_|Demo:/i)
  })

  it.each([
    'not-json',
    '{"text":"You have completed your cohort."}',
    '{"text":"<script>alert(1)</script>"}',
    '{"text":"Your next step is a demo."}',
    '{"text":"Explore https://example.com"}',
    '{"text":"You are making great progress at 65%."}',
    '{"text":"You have completed the cohort."}',
    `{"text":"${'x'.repeat(201)}"}`,
    '{"text":"Explore Experience Manager.","progressPercent":100}'
  ])('retains the default welcome for invalid output %s', async response => {
    const log = jest.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      await expect(personalizePremiumWelcome('DEMO_USER_012', {
        createClient: () => ({ generateContent: async () => response })
      })).resolves.toMatchObject({ status: 'fallback', text: null })
      expect(log).toHaveBeenCalled()
    } finally { log.mockRestore() }
  })

  it('falls back explicitly when the provider is unavailable', async () => {
    const log = jest.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      await expect(personalizePremiumWelcome('DEMO_USER_012', {
        createClient: () => { throw new Error('Unavailable') }
      })).resolves.toMatchObject({ status: 'fallback', text: null })
      expect(log).toHaveBeenCalled()
    } finally { log.mockRestore() }
  })

  it('does not expose arbitrary learners or use production identity', () => {
    expect(() => getPremiumHubData('real-user')).toThrow('Unknown')
    expect(() => getPremiumHubData('DEMO_USER_999')).toThrow('Unknown')
  })

  it.each(['DEMO_USER_001', 'DEMO_USER_011_1', 'DEMO_USER_012_1', 'DEMO_USER_013_1', 'DEMO_USER_014_1'])(
    'serves %s independently of AI through the existing local server', async id => {
    const createClient = jest.fn()
    const server = createServer({ premiumWelcomeDependencies: { createClient } })
    const request = Object.assign(Readable.from([]), {
      method: 'GET', url: `/api/mock/learners/${id}/premium-hub`,
      headers: { host: 'localhost:9081' }
    })
    const response = new EventEmitter()
    response.writeHead = jest.fn()
    const done = new Promise(resolve => { response.end = text => resolve(JSON.parse(text)) })
    server.emit('request', request, response)
    expect(await done).toMatchObject({ demoOnly: true, learnerId: id })
    expect(response.writeHead).toHaveBeenCalledWith(200, expect.any(Object))
    expect(createClient).not.toHaveBeenCalled()
    server.removeAllListeners()
  })
})
