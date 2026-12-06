const http = require('node:http')
const path = require('node:path')
const { Readable } = require('node:stream')
const { createServer } = require('../scripts/mock-for-you')
const { getMockLearnerContext } = require('../actions/mock-learner-context/api')
const { buildMockLearnerPage } = require('../actions/mock-learner-page/service')
const { getMockLearnerPage } = require('../actions/mock-learner-page/api')
const { planMyHubBlocks } = require('../actions/eds-block-planner/service')
const { PERSONALIZED_HERO } = require('../actions/shared/learning-blocks')
const { buildEdsBlockData } = require('../actions/eds-block-orchestrator/service')
const { populateEdsBlockJson } = require('../actions/eds-block-populator/service')
const { renderEdsSections } = require('../actions/eds-html-renderer/service')
const { GeminiError } = require('../actions/shared/gemini')
const { EdsBlockDataError } = require('../actions/eds-block-orchestrator/validation')
const { EdsBlockJsonError } = require('../actions/eds-block-populator/validation')
const { EdsHtmlRenderError } = require('../actions/eds-html-renderer/validation')
const learners = require('../mocks/learners.mock.json')
const learnerActivity = require('../mocks/learner-activity.mock.json')
const learnerActivitySupplement = require('../mocks/learner-activity.v2.mock.json')
const catalog = require('../mocks/for-you-catalog.v2.mock.json')
const { buildMockLearnerContext } = require('../actions/mock-learner-context/service')

let files
let dependencies
let client
let calls
let fetch

beforeEach(() => {
  files = structuredClone({
    'mocks/learners.mock.json': learners,
    'mocks/learner-activity.mock.json': learnerActivity,
    'mocks/for-you-catalog.v2.mock.json': catalog,
    'mocks/learner-activity.v2.mock.json': learnerActivitySupplement
  })
  calls = []
  client = { generateContent: jest.fn().mockResolvedValue('{"schemaVersion":1,"blocks":["cards","columns","cards"]}') }
  dependencies = {
    loadContext: id => {
      calls.push('context')
      return getMockLearnerContext(id, {
        readFile: filename => {
          const file = path.relative(path.join(__dirname, '..'), filename)
          if (!Object.hasOwn(files, file)) throw new Error('private file path')
          return typeof files[file] === 'string' ? files[file] : JSON.stringify(files[file])
        }
      })
    },
    plan: input => { calls.push('plan'); return planMyHubBlocks(input, { createClient: () => client }) },
    buildData: input => { calls.push('data'); return buildEdsBlockData(input) },
    populate: input => { calls.push('populate'); return populateEdsBlockJson(input) },
    render: input => { calls.push('render'); return renderEdsSections(input) }
  }
  fetch = jest.spyOn(global, 'fetch').mockImplementation(() => { throw new Error('No external or internal HTTP calls are allowed') })
  jest.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => jest.restoreAllMocks())

describe('mock learner-page composition', () => {
  it.each(learners.learners.map(learner => learner.id))('runs all existing stages in order for %s with mocked Gemini only', async learnerId => {
    const output = await buildMockLearnerPage({ learnerId, dependencies })
    expect(calls).toEqual(['context', 'plan', 'data', 'populate', 'render'])
    expect(output).toMatchObject({ schemaVersion: 2, demoOnly: true, source: 'synthetic-demo' })
    expect(Object.keys(output)).toEqual(['schemaVersion', 'demoOnly', 'source', 'sections', 'omittedSections', 'optionalPlan'])
    expect(output.sections.map(section => section.planIndex)).toEqual([0, 1, 2, 3])
    expect(output.omittedSections).toEqual([])
    const learner = learners.learners.find(learner => learner.id === learnerId)
    const signals = JSON.parse(client.generateContent.mock.calls[0][0].contents[0].parts[0].text).learnerSignals
    expect(signals).toMatchObject({
      personaId: learner.personaId, jobRole: learner.jobRole, interests: learner.interests
    })
    const plannerRequest = JSON.stringify(client.generateContent.mock.calls[0][0])
    expect(Object.keys(signals).sort()).toEqual([
      'activityCounts', 'demoOnly', 'interests', 'jobRole', 'personaId',
      'learningGoalThemes', 'latestActivityDate', 'skillEvidence',
      ...(learner.skills === undefined ? [] : ['simulatedSkills']), 'source'
    ].sort())
    expect(plannerRequest).not.toMatch(/course:|learningProgram:|goal:|session:|assessment:|achievement:|certificate:|Demo:|courseIds|durationMinutes|catalogVersion|recordedLearning/)
    expect(Buffer.byteLength(plannerRequest)).toBeLessThan(16 * 1024)
    expect(Object.keys(output)).not.toContain('catalog')
    expect(output).not.toHaveProperty('learning')
    expect(Buffer.byteLength(JSON.stringify(output))).toBeLessThan(64 * 1024)
    expect(output.sections[0]).toMatchObject({ planIndex: 0, block: PERSONALIZED_HERO })
    expect(output.sections[0].html).toContain(`<h1>Welcome, ${learner.jobRole}</h1>`)
    expect(output.optionalPlan).toEqual({ schemaVersion: 1, blocks: ['cards', 'columns', 'cards'] })
    for (const section of output.omittedSections) {
      expect(section).toMatchObject({ block: 'cards', status: 'empty', reason: 'no_learner_activity' })
    }
    expect(client.generateContent).toHaveBeenCalledTimes(1)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('passes the exact existing stage contracts without internal HTTP wrappers', async () => {
    const seen = {}
    for (const stage of ['plan', 'buildData', 'populate', 'render']) {
      const original = dependencies[stage]
      dependencies[stage] = input => { seen[stage] = input; return original(input) }
    }
    const output = await buildMockLearnerPage({ learnerId: 'DEMO_USER_001', dependencies })
    expect(Object.keys(seen.plan)).toEqual(['learnerContext'])
    expect(Object.keys(seen.buildData)).toEqual(['learnerContext', 'blockPlan'])
    expect(seen.buildData.learnerContext).toBe(seen.plan.learnerContext)
    expect(Object.keys(seen.populate)).toEqual(['blockData'])
    expect(Object.keys(seen.render)).toEqual(['populatedBlocks'])
    expect(output).toEqual({
      ...renderEdsSections(seen.render), schemaVersion: 2,
      optionalPlan: { schemaVersion: 1, blocks: ['cards', 'columns', 'cards'] }
    })
  })

  it('preserves standalone all-omitted rendering but rejects unavailable optional Cards in the mandatory page', async () => {
    dependencies.loadContext = learnerId => ({
      statusCode: 200, body: buildMockLearnerContext({ learnerId, learners, learnerActivity, catalog })
    })
    dependencies.plan = () => ({ schemaVersion: 1, blocks: ['cards'] })
    const { body: learnerContext } = dependencies.loadContext('DEMO_USER_002')
    const output = renderEdsSections({ populatedBlocks: populateEdsBlockJson({
      blockData: buildEdsBlockData({ learnerContext, blockPlan: { schemaVersion: 1, blocks: ['cards'] } })
    }) })
    expect(output.sections).toEqual([])
    expect(output.omittedSections).toEqual([
      { planIndex: 0, block: 'cards', status: 'empty', reason: 'no_learner_activity' }
    ])
    await expect(buildMockLearnerPage({ learnerId: 'DEMO_USER_002', dependencies }))
      .rejects.toThrow('not currently available')
  })

  it.each([
    ['plan', new GeminiError(503, 'Synthetic unavailable')],
    ['buildData', new EdsBlockDataError('EDS_HANDLER_FAILED', 'Synthetic data failure')],
    ['populate', new EdsBlockJsonError('Synthetic population failure')],
    ['render', new EdsHtmlRenderError('Synthetic renderer failure')]
  ])('preserves %s failure identity and does not continue or fallback', async (stage, error) => {
    dependencies[stage] = jest.fn(() => { throw error })
    await expect(buildMockLearnerPage({ learnerId: 'DEMO_USER_001', dependencies })).rejects.toBe(error)
    expect(calls).not.toContain('render')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('rejects invalid model output and a faulty injected plan before population', async () => {
    client.generateContent.mockResolvedValue('{"schemaVersion":1,"blocks":["header"]}')
    await expect(buildMockLearnerPage({ learnerId: 'DEMO_USER_001', dependencies })).rejects.toThrow('not planner-eligible')
    expect(calls).toEqual(['context', 'plan'])
    calls.length = 0
    dependencies.plan = () => ({ schemaVersion: 1, blocks: ['unknown'] })
    await expect(buildMockLearnerPage({ learnerId: 'DEMO_USER_001', dependencies })).rejects.toThrow('registered name')
    expect(calls).toEqual(['context'])
  })

  it('stops at an unknown learner and preserves the existing safe context error', async () => {
    await expect(buildMockLearnerPage({ learnerId: 'DEMO_USER_999', dependencies }))
      .rejects.toMatchObject({ statusCode: 404, message: 'Unknown demo learner ID.' })
    expect(calls).toEqual(['context'])
    expect(client.generateContent).not.toHaveBeenCalled()
  })
})

describe('independent local learner page route', () => {
  async function request (url = '/api/mock/learners/DEMO_USER_001/page', options = {}) {
    let handler
    const create = jest.spyOn(http, 'createServer').mockImplementation(fn => { handler = fn; return {} })
    try {
      createServer({
        getPage: id => getMockLearnerPage(id, { dependencies }),
        getContext: id => dependencies.loadContext(id),
        generate: async () => ({ title: 'Legacy', introduction: 'Copy', sections: [], suggestions: [] })
      })
    } finally {
      create.mockRestore()
    }
    const req = Readable.from(options.body ? [options.body] : [])
    Object.assign(req, {
      url, method: options.method || 'GET',
      headers: { host: 'localhost:9081', ...options.headers }
    })
    const response = {}
    await handler(req, {
      writeHead (statusCode, headers) { response.statusCode = statusCode; response.headers = { ...headers } },
      end (body) { response.body = body === undefined ? undefined : JSON.parse(body) }
    })
    return response
  }

  it.each(learners.learners.map(learner => learner.id))('returns the exact version-2 mandatory composition for %s', async id => {
    const response = await request(`/api/mock/learners/${id}/page`, { headers: { origin: 'http://localhost:3000' } })
    expect(response.statusCode).toBe(200)
    expect(response.body).toEqual(await buildMockLearnerPage({ learnerId: id, dependencies }))
    expect(response.headers).toMatchObject({
      'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': 'http://localhost:3000'
    })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('uses the decoded path ID, not query/body identity, and rejects malformed encoding', async () => {
    const response = await request('/api/mock/learners/%44EMO_USER_002/page?learnerId=DEMO_USER_001')
    expect(response.body.omittedSections).toEqual([])
    expect(response.body.sections[0]).toMatchObject({ block: PERSONALIZED_HERO, planIndex: 0 })
    expect(response.body.sections[0].html).toContain('<h1>Welcome, Business</h1>')
    const invalid = await request('/api/mock/learners/%E0%A4%A/page')
    expect(invalid.statusCode).toBe(400)
    expect(invalid.body).toEqual({ error: 'Invalid demo learner ID.' })
  })

  it('returns 404 for an unknown learner without a successful empty page', async () => {
    const response = await request('/api/mock/learners/DEMO_USER_999/page')
    expect(response.statusCode).toBe(404)
    expect(response.body).toEqual({ error: 'Unknown demo learner ID.' })
  })

  it.each([
    ['DEMO_USER_000', 404, 'Unknown demo learner ID.'],
    ['DEMO_USER_011', 404, 'Unknown demo learner ID.'],
    ['%20', 400, 'Invalid demo learner ID.'],
    ['DEMO_USER_04', 400, 'Invalid demo learner ID.'],
    ['..%2Fmocks%2Flearners.mock.json', 400, 'Invalid demo learner ID.']
  ])('rejects unlisted or malformed %s before planning', async (id, status, message) => {
    const response = await request(`/api/mock/learners/${id}/page`)
    expect(response.statusCode).toBe(status)
    expect(response.body).toEqual({ error: message })
    expect(calls).toEqual(['context'])
    expect(client.generateContent).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })

  it.each(['mocks/learners.mock.json', 'mocks/learner-activity.mock.json', 'mocks/for-you-catalog.v2.mock.json', 'mocks/learner-activity.v2.mock.json'])('reports missing %s as 503 without leaking paths or calling Gemini', async file => {
    delete files[file]
    const response = await request()
    expect(response.statusCode).toBe(503)
    expect(response.body).toHaveProperty('error')
    expect(JSON.stringify(response.body)).not.toContain('private')
    expect(client.generateContent).not.toHaveBeenCalled()
  })

  it.each(['mocks/learners.mock.json', 'mocks/learner-activity.mock.json', 'mocks/for-you-catalog.v2.mock.json', 'mocks/learner-activity.v2.mock.json'])('reports malformed %s as a safe 500', async file => {
    files[file] = '{private malformed content'
    const response = await request()
    expect(response.statusCode).toBe(500)
    expect(JSON.stringify(response.body)).not.toContain('private')
  })

  it('reports invalid fixture data without planning or inventing a learner', async () => {
    files['mocks/learners.mock.json'].demoOnly = false
    const response = await request()
    expect(response.statusCode).toBe(500)
    expect(client.generateContent).not.toHaveBeenCalled()
  })

  it.each([
    [503, 'GEMINI_API_KEY missing'],
    [502, 'private provider diagnostic'],
    [429, 'private rate-limit body']
  ])('sanitizes Gemini failure HTTP %i with no successful page', async (status, message) => {
    client.generateContent.mockRejectedValue(new GeminiError(status, message))
    const response = await request()
    expect(response.statusCode).toBe(status)
    expect(response.body).toHaveProperty('error')
    expect(JSON.stringify(response.body)).not.toContain('private')
    expect(JSON.stringify(console.error.mock.calls)).not.toContain('private')
  })

  it('reports absent real planner configuration without calling a provider', async () => {
    const previous = process.env.GEMINI_API_KEY
    try {
      delete process.env.GEMINI_API_KEY
      dependencies.plan = input => planMyHubBlocks(input)
      const response = await request()
      expect(response.statusCode).toBe(503)
      expect(fetch).not.toHaveBeenCalled()
    } finally {
      if (previous === undefined) delete process.env.GEMINI_API_KEY
      else process.env.GEMINI_API_KEY = previous
    }
  })

  it('reports planner client initialization failure safely', async () => {
    dependencies.plan = input => planMyHubBlocks(input, { createClient: () => { throw new Error('private initialization diagnostic') } })
    const response = await request()
    expect(response.statusCode).toBe(503)
    expect(JSON.stringify(response.body)).not.toContain('private')
  })

  it.each(['', '{', '{"schemaVersion":1,"blocks":["header"]}'])('rejects invalid planner response %s as 502', async text => {
    client.generateContent.mockResolvedValue(text)
    const response = await request()
    expect(response.statusCode).toBe(502)
    expect(response.body).toEqual({ error: 'Gemini returned an invalid EDS block plan.' })
  })

  it.each([
    ['buildData', new EdsBlockDataError('EDS_CONTEXT_INVALID', 'private context failure'), 'prepare data'],
    ['populate', new EdsBlockJsonError('private population failure'), 'populate'],
    ['render', new EdsHtmlRenderError('private render failure'), 'render'],
    ['plan', new Error('private unexpected failure'), 'generate']
  ])('maps %s pipeline failure to a safe 500', async (stage, error, expected) => {
    dependencies[stage] = () => { throw error }
    const response = await request()
    expect(response.statusCode).toBe(500)
    expect(response.body.error).toContain(expected)
    expect(JSON.stringify(response.body)).not.toContain('private')
  })

  it.each(['POST', 'PUT', 'DELETE', 'HEAD'])('rejects %s before invoking the pipeline', async method => {
    const response = await request(undefined, { method })
    expect(response.statusCode).toBe(405)
    expect(calls).toEqual([])
  })

  it.each([
    { host: 'attacker.example' }, { host: '0.0.0.0:9081' },
    { origin: 'https://attacker.example' }
  ])('preserves loopback Host/Origin checks for %p', async headers => {
    const response = await request(undefined, { headers })
    expect(response.statusCode).toBe(403)
    expect(calls).toEqual([])
  })

  it('keeps new preflight, existing context, and legacy mock response contracts independent', async () => {
    const preflight = await request(undefined, { method: 'OPTIONS' })
    expect(preflight.statusCode).toBe(204)
    expect(preflight.headers['Access-Control-Allow-Methods']).toBe('GET, OPTIONS')
    expect(calls).toEqual([])
    const context = await request('/api/mock/learners/DEMO_USER_002/context')
    expect(context.body.learner.id).toBe('DEMO_USER_002')
    expect(context.body).not.toHaveProperty('sections')
    const personas = await request('/api/mock-for-you')
    expect(personas.body.personas).toHaveLength(3)
    const legacy = await request('/api/mock-for-you', { method: 'POST', body: '{"personaId":"developer","query":""}' })
    expect(legacy.body.map(event => event.type)).toEqual(['section', 'suggestions', 'debug', 'done'])
    expect(client.generateContent).not.toHaveBeenCalled()
  })
})
