const http = require('node:http')
const path = require('node:path')
const { Readable } = require('node:stream')
const { createServer } = require('../scripts/mock-for-you')
const { getMockLearnerContext } = require('../actions/mock-learner-context/api')
const { buildMockLearnerContext } = require('../actions/mock-learner-context/service')
const learners = require('../mocks/learners.mock.json')
const learnerActivity = require('../mocks/learner-activity.mock.json')
const learnerActivitySupplement = require('../mocks/learner-activity.v2.mock.json')
const expandedCatalog = require('../mocks/for-you-catalog.v2.mock.json')

const catalog = {
  courses: expandedCatalog.courses,
  learningPrograms: expandedCatalog.learningPrograms
}

const page = {
  title: 'Local demo',
  introduction: 'Synthetic copy',
  sections: [{
    heading: 'Learning',
    description: 'Synthetic content',
    courses: [{ id: 'course:17048545', title: 'Content fragments', description: '', typeLabel: 'Course' }]
  }],
  suggestions: [{ type: 'explore', label: 'Explore', query: 'Explore learning' }]
}

let files
let readFile
let getContext
let generate
let handler
let fetch

async function request (url, { method = 'GET', headers = {}, body = '' } = {}) {
  const req = Readable.from(body ? [body] : [])
  Object.assign(req, { url, method, headers: { host: 'localhost:9081', ...headers } })
  const result = {}
  const res = {
    writeHead (statusCode, responseHeaders) {
      result.statusCode = statusCode
      result.headers = { ...responseHeaders }
    },
    end (responseBody) {
      result.body = responseBody === undefined ? undefined : JSON.parse(responseBody)
    }
  }
  await handler(req, res)
  return result
}

beforeEach(() => {
  files = structuredClone({
    'mocks/learners.mock.json': learners,
    'mocks/learner-activity.mock.json': learnerActivity,
    'mocks/for-you-catalog.v2.mock.json': expandedCatalog,
    'mocks/learner-activity.v2.mock.json': learnerActivitySupplement
  })
  readFile = jest.fn(filename => {
    const relative = path.relative(path.join(__dirname, '..'), filename)
    if (!Object.hasOwn(files, relative)) {
      throw Object.assign(new Error('private filesystem path and diagnostic'), { code: 'ENOENT' })
    }
    const data = files[relative]
    if (data instanceof Error) throw data
    return typeof data === 'string' ? data : JSON.stringify(data)
  })
  getContext = jest.fn(learnerId => getMockLearnerContext(learnerId, { readFile }))
  generate = jest.fn(async () => page)
  jest.spyOn(console, 'error').mockImplementation(() => {})
  fetch = jest.spyOn(global, 'fetch').mockImplementation(() => { throw new Error('Unexpected external request') })
  const create = jest.spyOn(http, 'createServer').mockImplementation(fn => { handler = fn; return {} })
  try {
    createServer({ generate, getContext })
  } finally {
    create.mockRestore()
  }
})

afterEach(() => jest.restoreAllMocks())

describe('local mock learner-context API', () => {
  it.each([
    ['DEMO_USER_001', [8, 2, 2, 4], [2, 1, 1, 0], [10, 3, 3, 4]],
    ['DEMO_USER_002', [8, 1, 2, 5], [1, 0, 1, 0], [9, 1, 3, 5]],
    ['DEMO_USER_003', [8, 6, 0, 2], [1, 1, 0, 0], [9, 7, 0, 2]],
    ['DEMO_USER_004', [8, 1, 1, 6], [1, 0, 0, 1], [9, 1, 1, 7]],
    ['DEMO_USER_005', [8, 3, 2, 3], [1, 0, 1, 0], [9, 3, 3, 3]],
    ['DEMO_USER_006', [8, 3, 2, 3], [1, 0, 1, 0], [9, 3, 3, 3]],
    ['DEMO_USER_007', [8, 0, 0, 8], [1, 0, 0, 1], [9, 0, 0, 9]],
    ['DEMO_USER_008', [6, 5, 0, 1], [1, 0, 1, 0], [7, 5, 1, 1]],
    ['DEMO_USER_009', [7, 2, 2, 3], [1, 0, 1, 0], [8, 2, 3, 3]],
    ['DEMO_USER_010', [2, 1, 1, 0], [0, 0, 0, 0], [2, 1, 1, 0]]
  ])('returns the exact Phase 3 context and summaries for %s', async (learnerId, courses, programs, overall) => {
    const response = await request(`/api/mock/learners/${learnerId}/context`)
    const expected = buildMockLearnerContext({ learnerId, learners, learnerActivity, learnerActivitySupplement, catalog })
    expect(response.statusCode).toBe(200)
    expect(response.body).toEqual(expected)
    expect(response.body.meta).toEqual({ schemaVersion: 1, demoOnly: true, source: 'synthetic-demo' })
    expect(Buffer.byteLength(JSON.stringify(response.body))).toBeLessThan(512 * 1024)
    expect(response.headers).toMatchObject({
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      Vary: 'Origin'
    })
    for (const [key, counts] of [['courses', courses], ['learningPrograms', programs], ['overall', overall]]) {
      const summary = response.body.summary[key]
      expect([summary.activityTotal, summary.enrolled, summary.started, summary.completed]).toEqual(counts)
    }
    expect(getContext).toHaveBeenCalledWith(learnerId)
    expect(readFile).toHaveBeenCalledTimes(4)
    expect(readFile.mock.calls.map(([, encoding]) => encoding)).toEqual(['utf8', 'utf8', 'utf8', 'utf8'])
    for (const collection of ['goals', 'skills', 'assessments', 'history', 'sessions', 'achievements', 'certificates']) {
      expect(response.body.learning[collection].every(item => item.learnerId === learnerId)).toBe(true)
    }
    expect(generate).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('uses the expanded collections without changing the catalog response shape or exposing fixture metadata', async () => {
    const response = await request('/api/mock/learners/DEMO_USER_010/context')
    expect(response.statusCode).toBe(200)
    expect(Object.keys(response.body.catalog)).toEqual(['courses', 'learningPrograms'])
    expect(response.body.catalog.courses).toHaveLength(300)
    expect(response.body.catalog.learningPrograms).toHaveLength(30)
    expect(response.body.summary.overall).toEqual({
      catalogTotal: 330, activityTotal: 2, enrolled: 1, started: 1, completed: 0
    })
    expect(Object.keys(response.body)).toEqual(['meta', 'learner', 'activity', 'summary', 'catalog', 'learning'])
    expect(response.body.learning.statistics.recordedLearningHours).toBe(0.25)
    expect(readFile.mock.calls.map(([filename]) => path.relative(path.join(__dirname, '..'), filename)))
      .toContain('mocks/for-you-catalog.v2.mock.json')
    expect(fetch).not.toHaveBeenCalled()
  })

  it.each([
    catalog => { catalog.catalogVersion = 1 },
    catalog => { catalog.courses[19].durationMinutes = 0 },
    catalog => { catalog.learningPrograms[9].courseIds[0] = 'course:missing-demo-reference' }
  ])('rejects invalid expanded metadata or relationships without falling back', async mutate => {
    mutate(files['mocks/for-you-catalog.v2.mock.json'])
    const response = await request('/api/mock/learners/DEMO_USER_010/context')
    expect(response.statusCode).toBe(500)
    expect(response.body).toEqual({
      error: 'Local mock learner data is invalid. Check the synthetic profiles, activity and catalog references.'
    })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('resolves an encoded Business ID from the path, ignoring query-selected identity', async () => {
    const response = await request('/api/mock/learners/%44EMO_USER_002/context?learnerId=DEMO_USER_001')
    expect(response.statusCode).toBe(200)
    expect(response.body.learner.id).toBe('DEMO_USER_002')
    expect(response.body.activity.enrollments).toHaveLength(9)
    expect(response.body.activity.enrollments.every(item => item.learnerId === 'DEMO_USER_002')).toBe(true)
    expect(getContext).toHaveBeenCalledWith('DEMO_USER_002')
  })

  it('joins the Manager activity to the Workfront course without adding in-progress activity', async () => {
    const response = await request('/api/mock/learners/DEMO_USER_003/context')
    expect(response.body.activity.enrollments).toHaveLength(9)
    expect(response.body.activity.enrollments.find(item => item.loId === 'course:16059668')).toMatchObject({
      loId: 'course:16059668',
      type: 'course',
      state: 'COMPLETED',
      progressPercent: 100,
      catalogItem: { id: 'course:16059668', title: 'Adobe Workfront Part 2 - 09OD' }
    })
    expect(response.body.activity.startedIds).toEqual([])
  })

  it('returns 404 for an unknown learner without fabricating a context', async () => {
    const response = await request('/api/mock/learners/DEMO_USER_999/context')
    expect(response.statusCode).toBe(404)
    expect(response.body).toEqual({ error: 'Unknown demo learner ID.' })
  })

  it('uses the available fixture roster as the allowlist, not only the learner ID format', async () => {
    files['mocks/learners.mock.json'].learners = files['mocks/learners.mock.json'].learners
      .filter(learner => learner.id !== 'DEMO_USER_010')
    const response = await request('/api/mock/learners/DEMO_USER_010/context')
    expect(response.statusCode).toBe(404)
    expect(response.body).toEqual({ error: 'Unknown demo learner ID.' })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('returns 400 for an invalid learner ID and never uses it as a dataset path', async () => {
    const response = await request('/api/mock/learners/%2Fprivate%2Funknown/context')
    expect(response.statusCode).toBe(400)
    expect(response.body).toEqual({ error: 'Invalid demo learner ID.' })
    expect(readFile.mock.calls.map(([filename]) => path.relative(path.join(__dirname, '..'), filename))).toEqual([
      'mocks/learners.mock.json',
      'mocks/learner-activity.mock.json',
      'mocks/for-you-catalog.v2.mock.json',
      'mocks/learner-activity.v2.mock.json'
    ])
  })

  it('rejects malformed URL encoding before loading datasets', async () => {
    const response = await request('/api/mock/learners/%E0%A4%A/context')
    expect(response.statusCode).toBe(400)
    expect(response.body).toEqual({ error: 'Invalid demo learner ID.' })
    expect(getContext).not.toHaveBeenCalled()
    expect(readFile).not.toHaveBeenCalled()
  })

  it.each([
    ['mocks/learners.mock.json', 'Synthetic learner profiles'],
    ['mocks/learner-activity.mock.json', 'Synthetic learner activity'],
    ['mocks/for-you-catalog.v2.mock.json', 'Local learning catalog'],
    ['mocks/learner-activity.v2.mock.json', 'Supplemental synthetic learner activity']
  ])('returns a safe 503 when %s is missing', async (file, label) => {
    delete files[file]
    const response = await request('/api/mock/learners/DEMO_USER_001/context')
    expect(response.statusCode).toBe(503)
    expect(response.body).toEqual({ error: `${label} could not be loaded.` })
    expect(JSON.stringify(response.body)).not.toContain('private filesystem')
    expect(JSON.stringify(console.error.mock.calls)).not.toContain('private filesystem')
  })

  it('treats unreadable local data as a server error without exposing filesystem details', async () => {
    files['mocks/learners.mock.json'] = Object.assign(new Error('/private/internal-path: secret diagnostic'), { code: 'EACCES' })
    const response = await request('/api/mock/learners/DEMO_USER_001/context')
    expect(response.statusCode).toBe(503)
    expect(response.body).toEqual({ error: 'Synthetic learner profiles could not be loaded.' })
    expect(JSON.stringify(console.error.mock.calls)).not.toContain('internal-path')
  })

  it.each([
    ['mocks/learners.mock.json', 'Synthetic learner profiles'],
    ['mocks/learner-activity.mock.json', 'Synthetic learner activity'],
    ['mocks/for-you-catalog.v2.mock.json', 'Local learning catalog'],
    ['mocks/learner-activity.v2.mock.json', 'Supplemental synthetic learner activity']
  ])('returns a safe 500 for malformed JSON in %s', async (file, label) => {
    files[file] = '{private-malformed-content'
    const response = await request('/api/mock/learners/DEMO_USER_001/context')
    expect(response.statusCode).toBe(500)
    expect(response.body).toEqual({ error: `${label} must contain valid JSON.` })
    expect(JSON.stringify(response.body)).not.toContain('private-malformed-content')
  })

  it.each([
    ['mocks/learners.mock.json', 'learners'],
    ['mocks/learner-activity.mock.json', 'enrollments'],
    ['mocks/for-you-catalog.v2.mock.json', 'courses'],
    ['mocks/learner-activity.v2.mock.json', 'sessions']
  ])('rejects invalid collection structure in %s', async (file, collection) => {
    files[file][collection] = null
    const response = await request('/api/mock/learners/DEMO_USER_001/context')
    expect(response.statusCode).toBe(500)
    expect(response.body).toEqual({
      error: 'Local mock learner data is invalid. Check the synthetic profiles, activity and catalog references.'
    })
  })

  it('rejects invalid synthetic metadata instead of returning live-shaped data', async () => {
    files['mocks/learners.mock.json'].demoOnly = false
    const response = await request('/api/mock/learners/DEMO_USER_001/context')
    expect(response.statusCode).toBe(500)
    expect(response.body).toHaveProperty('error')
    expect(response.body).not.toHaveProperty('learner')
  })

  it('distinguishes unavailable session time from a known zero', async () => {
    const response = await request('/api/mock/learners/DEMO_USER_008/context')
    expect(response.statusCode).toBe(200)
    expect(response.body.learning.sessions).toEqual([])
    expect(response.body.learning.sessionCoverage.available).toBe(false)
    expect(response.body.learning.statistics).toMatchObject({
      recordedLearningMinutes: null, recordedLearningHours: null, completedSessionCount: null
    })
  })

  it.each([
    data => { data.goals[0].relatedLoIds = ['course:missing-demo-reference'] },
    data => { data.assessments[0].score = 101 },
    data => { data.sessions[0].durationMinutes = 0 },
    data => { data.history[0].entityId = 'private-invalid-evidence' },
    data => { data.achievements[0].loId = 'course:missing-demo-reference' }
  ])('rejects unsupported rich evidence without a successful baseline fallback', async mutate => {
    mutate(files['mocks/learner-activity.v2.mock.json'])
    const response = await request('/api/mock/learners/DEMO_USER_010/context')
    expect(response.statusCode).toBe(500)
    expect(response.body).toEqual({
      error: 'Local mock learner data is invalid. Check the synthetic profiles, activity and catalog references.'
    })
    expect(response.body).not.toHaveProperty('learning')
  })

  it('rejects missing and ambiguous catalog references', async () => {
    const original = structuredClone(files['mocks/for-you-catalog.v2.mock.json'])
    files['mocks/for-you-catalog.v2.mock.json'].courses.shift()
    expect((await request('/api/mock/learners/DEMO_USER_001/context')).statusCode).toBe(500)
    files['mocks/for-you-catalog.v2.mock.json'] = original
    files['mocks/for-you-catalog.v2.mock.json'].courses.push(original.courses[0])
    expect((await request('/api/mock/learners/DEMO_USER_001/context')).statusCode).toBe(500)
  })

  it('rejects wrong catalog item types rather than correcting them', async () => {
    files['mocks/for-you-catalog.v2.mock.json'].courses[0].typeLabel = 'Learning program'
    const response = await request('/api/mock/learners/DEMO_USER_001/context')
    expect(response.statusCode).toBe(500)
    expect(response.body).toHaveProperty('error')
  })

  it.each([
    ['state', 'PAUSED'],
    ['progressPercent', 101]
  ])('rejects invalid activity %s with a server error', async (field, value) => {
    files['mocks/learner-activity.mock.json'].enrollments[0][field] = value
    const response = await request('/api/mock/learners/DEMO_USER_002/context')
    expect(response.statusCode).toBe(500)
    expect(response.body).not.toHaveProperty('activity')
  })

  it.each(['POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'])('returns 405 for %s without reading fixtures', async method => {
    const response = await request('/api/mock/learners/DEMO_USER_001/context', { method, body: '{}' })
    expect(response.statusCode).toBe(405)
    expect(response.body).toEqual({ error: 'Method not allowed.' })
    expect(getContext).not.toHaveBeenCalled()
    expect(readFile).not.toHaveBeenCalled()
  })

  it.each([
    { host: 'attacker.example:9081' },
    { host: 'localhost.attacker.example:9081' },
    { host: '0.0.0.0:9081' },
    { origin: 'https://attacker.example' }
  ])('preserves Host and Origin restrictions for %p', async headers => {
    const response = await request('/api/mock/learners/DEMO_USER_001/context', { headers })
    expect(response.statusCode).toBe(403)
    expect(getContext).not.toHaveBeenCalled()
    expect(readFile).not.toHaveBeenCalled()
  })

  it('supports only GET and OPTIONS in approved-origin context preflight', async () => {
    const response = await request('/api/mock/learners/DEMO_USER_001/context', {
      method: 'OPTIONS',
      headers: { origin: 'http://localhost:3000' }
    })
    expect(response.statusCode).toBe(204)
    expect(response.headers).toMatchObject({
      'Access-Control-Allow-Origin': 'http://localhost:3000',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    })
    expect(getContext).not.toHaveBeenCalled()
  })

  it('preserves the existing persona GET, generation events and legacy preflight', async () => {
    const personas = await request('/api/mock-for-you')
    expect(personas.body).toEqual({
      personas: [
        { id: 'developer', label: 'Developer' },
        { id: 'business', label: 'Business' },
        { id: 'manager', label: 'Manager' }
      ]
    })
    const generated = await request('/api/mock-for-you', {
      method: 'POST',
      body: JSON.stringify({ personaId: 'developer', query: '' })
    })
    expect(generated.statusCode).toBe(200)
    expect(generate).toHaveBeenCalledWith('developer', '')
    expect(generated.body.map(event => event.type)).toEqual(['section', 'section', 'suggestions', 'debug', 'done'])
    expect(generated.body[4]).toEqual({ type: 'done', title: 'Local demo', usedCourses: ['course:17048545'] })
    const preflight = await request('/api/mock-for-you', { method: 'OPTIONS' })
    expect(preflight.statusCode).toBe(204)
    expect(preflight.headers['Access-Control-Allow-Methods']).toBe('GET, POST, OPTIONS')
    expect(getContext).not.toHaveBeenCalled()
    expect(readFile).not.toHaveBeenCalled()
  })

  it('sanitizes unexpected route dependency failures', async () => {
    getContext.mockRejectedValue(new Error('/private/internal-path: secret diagnostic'))
    const response = await request('/api/mock/learners/DEMO_USER_001/context')
    expect(response.statusCode).toBe(500)
    expect(response.body).toEqual({ error: 'Unable to load the mock learner context.' })
    expect(JSON.stringify(console.error.mock.calls)).not.toContain('internal-path')
  })
})
