const { createServer, generatePage, parseCatalog } = require('../scripts/mock-for-you')
const { parseRawCatalog } = require('../scripts/import-for-you-catalog')
const http = require('node:http')
const { Readable } = require('node:stream')

const response = (page) => ({
  ok: true,
  json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(page) }] } }] })
})

const page = {
  title: 'For you',
  introduction: 'Explore learning content.',
  suggestions: [{ label: 'Explore more', query: 'Show more learning content' }]
}

const firstDocument = {
  data: [
    { type: 'searchResult', id: 'private-id-1', attributes: { name: 'Private AEM course', description: '<p>Private component details</p>', modelSubType: 'course', imageUrl: 'https://example.test/?token=private-token' } },
    { type: 'searchResult', id: 'private-id-2', attributes: { name: 'Private Analytics program', description: 'Analytics details', modelSubType: 'learningProgram' } }
  ],
  included: [
    { type: 'learningObject', id: 'included-course', attributes: { loType: 'course', localizedMetadata: [{ name: 'Safety basics', description: 'Other topic' }] } },
    { type: 'learningObject', id: 'excluded-program', attributes: { loType: 'learningProgram', localizedMetadata: [{ name: 'Excluded item' }] } },
    { type: 'enrollment', id: 'excluded-enrollment' }
  ]
}
const secondDocument = {
  data: [
    { type: 'learningObject', id: 'private-id-3', attributes: { loType: 'course', localizedMetadata: [{ locale: 'en-US', name: 'Private Acrobat course', description: 'Document details' }] } },
    { type: 'learningObject', id: 'private-id-1', attributes: { localizedMetadata: [{ name: 'Duplicate' }] } }
  ]
}
const imported = parseRawCatalog(`${JSON.stringify(firstDocument)}\n${JSON.stringify(secondDocument)}`)
const catalog = parseCatalog(JSON.stringify(imported))

test('imports concatenated ALM results without signed URLs or other included resources', () => {
  expect(catalog).toEqual([
    { id: 'private-id-2', title: 'Private Analytics program', description: 'Analytics details', typeLabel: 'Learning program' },
    { id: 'private-id-1', title: 'Private AEM course', description: 'Private component details', typeLabel: 'Course' },
    { id: 'private-id-3', title: 'Private Acrobat course', description: 'Document details', typeLabel: 'Course' },
    { id: 'included-course', title: 'Safety basics', description: 'Other topic', typeLabel: 'Course' }
  ])
  expect(JSON.stringify(imported)).not.toContain('private-token')
  expect(() => parseRawCatalog(`${JSON.stringify(firstDocument)}\n{`)).toThrow('capture is invalid')
  expect(() => parseRawCatalog('{"data":[]}')).toThrow('no usable learning items')
  const withUrl = { data: [{ ...firstDocument.data[0], attributes: { ...firstDocument.data[0].attributes, description: 'https://example.test/secret' } }] }
  expect(() => parseRawCatalog(JSON.stringify(withUrl))).toThrow('URL or possible credential')
})

test('loads only valid normalized course and learning program data', () => {
  expect(() => parseCatalog('{')).toThrow('catalog is invalid')
  expect(() => parseCatalog(JSON.stringify({ courses: [], learningPrograms: [] }))).toThrow('no usable learning items')
  expect(() => parseCatalog(JSON.stringify({ courses: [imported.learningPrograms[0]], learningPrograms: [] })))
    .toThrow('invalid learning item')
  expect(() => parseCatalog(JSON.stringify({ courses: [imported.courses[0], imported.courses[0]], learningPrograms: [] })))
    .toThrow('invalid learning item')
  expect(() => parseCatalog(JSON.stringify({
    courses: [{ ...imported.courses[0], description: 'https://example.test/secret' }],
    learningPrograms: []
  }))).toThrow('invalid learning item')
})

test('matches locally without sending catalog, query or persona to Gemini', async () => {
  const fetch = jest.fn(async () => response(page))
  const result = await generatePage('developer', 'Private component details', { apiKey: 'test-key', fetch, catalog })
  expect(result.sections[0].courses.map(course => course.id)).toEqual(['private-id-1', 'private-id-3', 'private-id-2'])
  const [url, options] = fetch.mock.calls[0]
  expect(url).toContain('/models/gemini-3.5-flash-lite:generateContent')
  expect(options.headers['x-goog-api-key']).toBe('test-key')
  for (const privateValue of ['private-id', 'Private', 'component', 'Analytics', 'Acrobat', 'developer', 'private-token']) {
    expect(options.body).not.toContain(privateValue)
  }
  expect(result.sections[0].courses[0]).not.toHaveProperty('progressPercent')
})

test('different personas show locally matched topics without unrelated fallback items', async () => {
  const topicCatalog = [
    { id: 'fragment', title: 'Build Content Fragments', description: '', typeLabel: 'Course' },
    { id: 'platform', title: 'Manage Experience Platform', description: '', typeLabel: 'Course' },
    { id: 'proof', title: 'Managing Proof in Workfront', description: '', typeLabel: 'Course' },
    { id: 'journey', title: 'Marketing Journeys', description: '', typeLabel: 'Course' },
    { id: 'unrelated', title: 'Unrelated subject', description: '', typeLabel: 'Course' }
  ]
  const fetch = jest.fn(async () => response(page))
  const expected = [
    ['developer', ['fragment', 'platform']],
    ['business', ['journey']],
    ['manager', ['proof']]
  ]
  for (const [persona, ids] of expected) {
    const result = await generatePage(persona, '', { apiKey: 'key', fetch, catalog: topicCatalog })
    expect(result.sections.flatMap(section => section.courses.map(course => course.id))).toEqual(ids)
  }
  expect(new Set(fetch.mock.calls.map(([, options]) => options.body)).size).toBe(1)
  await expect(generatePage('manager', '', { apiKey: 'key', fetch, catalog: [topicCatalog[0]] }))
    .rejects.toThrow('No learning items match')
})

test('groups selected items into persona-specific sections without duplicates or empty sections', async () => {
  const topicCatalog = [
    { id: 'fragments-course', title: 'Build Content Fragments', description: 'Content', typeLabel: 'Course' },
    { id: 'fragments-program', title: 'Content Fragments', description: 'Content', typeLabel: 'Learning program' },
    { id: 'other', title: 'Other AEM Content', description: 'Content', typeLabel: 'Course' }
  ]
  const fetch = jest.fn(async () => response(page))
  const result = await generatePage('developer', '', { apiKey: 'key', fetch, catalog: topicCatalog })
  expect(result.sections.map(section => [section.heading, section.courses.map(course => course.id)])).toEqual([
    ['Content Fragment Learning', ['fragments-course', 'fragments-program']],
    ['Other Matching Learning', ['other']]
  ])
  const search = await generatePage('developer', 'Other', { apiKey: 'key', fetch, catalog: topicCatalog })
  expect(search.sections.map(section => section.heading)).toEqual(['Other Matching Learning'])
  expect(search.sections[0].courses.map(course => course.id)).toEqual(['other'])
})

test('business persona groups journeys and Marketo into separate sections', async () => {
  const catalog = [
    { id: 'journey', title: 'Marketing Journeys', description: '', typeLabel: 'Course' },
    { id: 'marketo', title: 'Marketo Fundamentals', description: '', typeLabel: 'Course' }
  ]
  const result = await generatePage('business', '', { apiKey: 'key', fetch: async () => response(page), catalog })
  expect(result.sections.map(section => [section.heading, section.courses.map(course => course.id)])).toEqual([
    ['Journeys and Campaigns', ['journey']],
    ['Marketo Learning', ['marketo']]
  ])
})

test('reports no local matches without calling Gemini', async () => {
  const fetch = jest.fn()
  await expect(generatePage('developer', 'unmatchedterm', { apiKey: 'key', fetch, catalog })).rejects.toThrow('No learning items match')
  expect(fetch).not.toHaveBeenCalled()
})

test('rejects malformed follow-up suggestions', async () => {
  const fetch = async () => response({ ...page, suggestions: [{ label: 'Explore' }] })
  await expect(generatePage('developer', '', { apiKey: 'key', fetch, catalog })).rejects.toThrow('invalid suggestions')
})

test('configuration and provider errors are explicit, without a fallback', async () => {
  const fetch = jest.fn()
  await expect(generatePage('developer', '', { apiKey: '', fetch })).rejects.toThrow('GEMINI_API_KEY')
  expect(fetch).not.toHaveBeenCalled()
  await expect(generatePage('developer', '', { apiKey: 'key', catalog, fetch: async () => ({ ok: false, status: 429 }) })).rejects.toThrow('rate limit')
  await expect(generatePage('bad-persona', '', { apiKey: 'key', fetch })).rejects.toThrow('valid demo persona')
})

test('retries temporary Gemini 503 responses and keeps model requests generic', async () => {
  const fetch = jest.fn()
    .mockResolvedValueOnce({ ok: false, status: 503 })
    .mockResolvedValueOnce({ ok: false, status: 503 })
    .mockResolvedValueOnce(response(page))
  const wait = jest.fn(async () => {})
  const result = await generatePage('developer', '', { apiKey: 'key', catalog, fetch, wait })
  expect(result.sections).toHaveLength(1)
  expect(fetch).toHaveBeenCalledTimes(3)
  expect(wait).toHaveBeenCalledTimes(2)
  expect(wait.mock.calls[0][0]).toBeGreaterThanOrEqual(500)
  expect(wait.mock.calls[1][0]).toBeGreaterThanOrEqual(1000)
  expect(new Set(fetch.mock.calls.map(([, options]) => options.body)).size).toBe(1)
})

test('returns a clear error after bounded 503 retries without a fallback', async () => {
  const fetch = jest.fn(async () => ({ ok: false, status: 503 }))
  const wait = jest.fn(async () => {})
  await expect(generatePage('developer', '', { apiKey: 'key', catalog, fetch, wait }))
    .rejects.toThrow('Gemini is temporarily unavailable (HTTP 503)')
  expect(fetch).toHaveBeenCalledTimes(3)
  expect(wait).toHaveBeenCalledTimes(2)
})

test.each([
  [400, 'API_KEY_INVALID', /rejected the API key/],
  [403, 'SERVICE_DISABLED', /not enabled/],
  [403, 'API_KEY_SERVICE_BLOCKED', /key restrictions/],
  [404, '', /model not found/],
  [400, '', /HTTP 400/]
])('reports safe Gemini error details for HTTP %i', async (status, reason, expected) => {
  const fetch = async () => ({
    ok: false,
    status,
    json: async () => ({ error: { message: 'private upstream detail', details: [{ reason }] } })
  })
  await expect(generatePage('developer', '', { apiKey: 'key', fetch, catalog })).rejects.toThrow(expected)
})

test('HTTP handler exposes mock personas and rejects untrusted origins', async () => {
  let handler
  const create = jest.spyOn(http, 'createServer').mockImplementation(fn => { handler = fn; return {} })
  try {
    createServer({
      generate: async () => ({
        title: '<script>Demo</script>',
        introduction: 'Demo',
        sections: [
          {
            heading: 'Explore',
            description: '<img src=x onerror=alert(1)>',
            courses: [{ id: 'aem-basics', title: 'AEM', description: 'Learn', typeLabel: 'Course' }]
          },
          {
            heading: 'More learning',
            description: 'Browse',
            courses: [{ id: 'other', title: 'Other', description: 'Learn', typeLabel: 'Course' }]
          }
        ],
        suggestions: [{ type: 'explore', label: 'More', query: 'More AEM' }]
      })
    })
    const request = async (method, origin, body = '') => {
      const req = Readable.from(body ? [body] : [])
      Object.assign(req, { method, url: '/api/mock-for-you', headers: { host: 'localhost:9081', origin } })
      const res = {
        writeHead: jest.fn(function (status, headers) { this.status = status; this.headers = headers }),
        end: jest.fn(function (data) { this.body = data })
      }
      await handler(req, res)
      return res
    }
    const list = await request('GET')
    expect(JSON.parse(list.body).personas).toHaveLength(3)
    const denied = await request('GET', 'https://example.com')
    expect(denied.status).toBe(403)
    const result = await request('POST', 'http://localhost:3000', JSON.stringify({ personaId: 'developer', query: '' }))
    expect(result.status).toBe(200)
    const events = JSON.parse(result.body)
    expect(events.map(event => event.type)).toEqual(['section', 'section', 'section', 'suggestions', 'debug', 'done'])
    expect(events[0]).toMatchObject({
      index: 0,
      html: expect.stringContaining('&lt;script&gt;Demo&lt;/script&gt;')
    })
    expect(events[0].html).not.toContain('<script>')
    expect(events[1].html).toContain('&lt;img src=x onerror=alert(1)&gt;')
    expect(events[1].html).not.toContain('<img')
    expect(events[1].html).toContain('<h4>AEM</h4>')
    expect(events[1]).not.toHaveProperty('data')
    expect(events[2]).toMatchObject({ index: 2, html: expect.stringContaining('<h4>Other</h4>') })
    expect(events[3].items[0]).toMatchObject({ type: 'explore', label: 'More', query: 'More AEM' })
    expect(events[4].timings).toEqual({ generation: expect.any(Number), total: expect.any(Number) })
    expect(events[5].usedCourses).toEqual(['aem-basics', 'other'])
  } finally {
    create.mockRestore()
  }
})
