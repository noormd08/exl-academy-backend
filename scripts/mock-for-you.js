/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const http = require('node:http')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const { getMockLearnerContext } = require('../actions/mock-learner-context/api')
const { createTextGenerationClient } = require('../actions/shared/text-generation')
const { getMockCohortDetail, getMockCourseDetail } = require('../actions/mock-detail-pages/api')
const { getMockLearnerPage } = require('../actions/mock-learner-page/api')
const { validateRecommendationQuery } = require('../actions/eds-block-planner/availability')
const { EdsPlanValidationError } = require('../actions/eds-block-planner/validation')
const { TextGenerationError } = require('../actions/shared/text-generation-error')
const { validatePageContextHistory } = require('../actions/mock-learner-page/page-context')
const { buildCompleteGuideEvents, streamCompleteGuideEvents } = require('../actions/ai-content/complete-guide-page')
const {
  GuideReferenceError, validateGuideCapabilities, validateRequiredGuideSections,
  COHORT_PRESENTATION_CAPABILITY
} = require('../actions/ai-content/complete-guide')
const { GuideFormatError } = require('../actions/ai-content/section-stream')
const { loadRoleContext } = require('../actions/mock-profile/context')
const { getPremiumHubData, personalizePremiumWelcome } = require('../actions/mock-learner-page/premium-hub')

const personas = [
  {
    id: 'developer', label: 'Developer', interests: ['AEM', 'content fragments', 'AEP', 'experience platform'],
    sections: [
      { heading: 'Content Fragment Learning', description: 'Explore learning content about building content fragments.', terms: ['content fragment'] },
      { heading: 'Experience Platform Learning', description: 'Explore Experience Platform learning content.', terms: ['experience platform', 'aep'] }
    ]
  },
  {
    id: 'business', label: 'Business', interests: ['Marketo', 'journeys', 'campaigns'],
    sections: [
      { heading: 'Journeys and Campaigns', description: 'Explore journeys and campaigns learning content.', terms: ['journey', 'campaign'] },
      { heading: 'Marketo Learning', description: 'Explore Marketo learning content.', terms: ['marketo'] }
    ]
  },
  {
    id: 'manager', label: 'Manager', interests: ['Workfront', 'proof'],
    sections: [
      { heading: 'Workfront Learning', description: 'Explore Workfront learning content.', terms: ['workfront'] },
      { heading: 'Managing Proof', description: 'Explore learning content about managing proof.', terms: ['proof'] }
    ]
  }
]

function error (status, message) {
  const err = new Error(message)
  err.status = status
  return err
}

function validateGuideProfile (profile, actual) {
  const keys = ['role', 'interests', 'industryInterests', 'learningInterests']
  const valid = profile && typeof profile === 'object' && !Array.isArray(profile) &&
    Object.keys(profile).length === keys.length && keys.every(key => Object.hasOwn(profile, key)) &&
    profile.role === actual.role &&
    keys.slice(1).every(key => Array.isArray(profile[key]) && profile[key].length === actual[key].length &&
      profile[key].every((value, index) => value === actual[key][index]))
  if (!valid) {
    const err = error(400, 'Synthetic profile does not match the backend. Update the demo profile fixture.')
    err.code = 'SYNTHETIC_PROFILE_MISMATCH'
    throw err
  }
}

async function readJsonBody (req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += bytes.length
    if (size > 16384) throw error(413, 'Request is too large.')
    chunks.push(bytes)
  }
  let payload
  try {
    payload = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw error(400, 'Request must be valid JSON.')
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw error(400, 'Request must be a JSON object.')
  return payload
}

function parseCatalog (source) {
  let catalog
  try {
    catalog = JSON.parse(source)
  } catch {
    throw error(503, 'The local course catalog is invalid.')
  }
  if (!catalog || !Array.isArray(catalog.courses) || !Array.isArray(catalog.learningPrograms)) {
    throw error(503, 'The local course catalog is invalid.')
  }
  const items = []
  const seen = new Set()
  for (const [entries, typeLabel] of [[catalog.learningPrograms, 'Learning program'], [catalog.courses, 'Course']]) {
    for (const item of entries) {
      if (!item || typeof item.id !== 'string' || !item.id.trim() || seen.has(item.id) ||
          typeof item.title !== 'string' || !item.title.trim() || typeof item.description !== 'string' ||
          item.typeLabel !== typeLabel ||
          /https?:\/\/|cp_oauth_jwt|bearer\s|access_token/i.test(`${item.id} ${item.title} ${item.description}`)) {
        throw error(503, 'The local course catalog contains an invalid learning item.')
      }
      seen.add(item.id)
      items.push({ id: item.id, title: item.title, description: item.description, typeLabel })
    }
  }
  if (!items.length) throw error(503, 'The local course catalog contains no usable learning items.')
  return items
}

function loadCatalog () {
  let source
  try {
    source = readFileSync(path.join(__dirname, 'for-you-catalog.json'), 'utf8')
  } catch {
    throw error(503, 'The local course catalog could not be read. Run npm run import:for-you-catalog.')
  }
  return parseCatalog(source)
}

function selectCourses (catalog, persona, query) {
  const stopWords = new Set(['the', 'and', 'for', 'with', 'about', 'learn', 'learning', 'course', 'courses', 'explore', 'want'])
  const words = text => [...new Set((text.toLowerCase().match(/[a-z0-9]+/g) || []).filter(word => word.length > 2 && !stopWords.has(word)))]
  const queryWords = words(query)
  const interestWords = words(persona.interests.join(' '))
  const ranked = catalog.map((course, index) => {
    const title = words(course.title)
    const description = words(course.description)
    const score = terms => terms.reduce((sum, term) => sum + (title.includes(term) ? 3 : 0) + (description.includes(term) ? 1 : 0), 0)
    return { course, index, queryScore: score(queryWords), interestScore: score(interestWords) }
  })
  const matches = ranked.filter(item => queryWords.length ? item.queryScore > 0 : item.interestScore > 0)
  matches.sort((a, b) => b.queryScore - a.queryScore || b.interestScore - a.interestScore ||
    Number(b.course.typeLabel === 'Course') - Number(a.course.typeLabel === 'Course') || a.index - b.index)
  if (!matches.length) throw error(404, 'No learning items match your search or interests in the local catalog.')
  return matches.slice(0, 8).map(item => item.course)
}

function buildPersonaSections (persona, courses) {
  const sections = persona.sections.map(({ heading, description }) => ({ heading, description, courses: [] }))
  const other = { heading: 'Other Matching Learning', description: 'Explore more matches from the local catalog.', courses: [] }
  for (const course of courses) {
    const title = course.title.toLowerCase()
    const index = persona.sections.findIndex(section =>
      section.terms.some(term => title.includes(term)))
    if (index === -1) other.courses.push(course)
    else sections[index].courses.push(course)
  }
  return [...sections, other].filter(section => section.courses.length)
}

function validateOutput (text) {
  let output
  try {
    output = JSON.parse(text)
  } catch {
    throw error(502, 'The AI service returned invalid JSON.')
  }
  const validText = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max
  if (!output || !validText(output.title, 120) || !validText(output.introduction, 600)) {
    throw error(502, 'The AI service returned an invalid page.')
  }
  if (!Array.isArray(output.suggestions) || output.suggestions.length < 1 || output.suggestions.length > 4) {
    throw error(502, 'The AI service returned invalid suggestions.')
  }
  const suggestions = output.suggestions.map(suggestion => {
    if (!suggestion || !validText(suggestion.label, 100) || !validText(suggestion.query, 500)) {
      throw error(502, 'The AI service returned invalid suggestions.')
    }
    return { type: 'explore', label: suggestion.label, query: suggestion.query }
  })
  return { title: output.title, introduction: output.introduction, suggestions }
}

function escapeHtml (value) {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
  return String(value).replace(/[&<>"']/g, character => entities[character])
}

function renderHeroTemplate (page) {
  return `<div class="mock-for-you-hero"><h2>${escapeHtml(page.title)}</h2><p>${escapeHtml(page.introduction)}</p></div>`
}

function renderCourseSectionTemplate (section) {
  const cards = section.courses.map(course => {
    const description = course.description ? `<p>${escapeHtml(course.description)}</p>` : ''
    return `<article class="mock-for-you-course"><p class="mock-for-you-label">${escapeHtml(course.typeLabel)}</p><h4>${escapeHtml(course.title)}</h4>${description}</article>`
  }).join('')
  return `<section class="mock-for-you-results-section"><h3>${escapeHtml(section.heading)}</h3><p>${escapeHtml(section.description)}</p><div class="mock-for-you-courses">${cards}</div></section>`
}

function buildEvents (page, timings) {
  const sections = [{
    type: 'section',
    index: 0,
    html: renderHeroTemplate(page)
  }]
  page.sections.forEach(section => {
    sections.push({
      type: 'section',
      index: sections.length,
      html: renderCourseSectionTemplate(section)
    })
  })
  return [
    ...sections,
    { type: 'suggestions', items: page.suggestions },
    { type: 'debug', timings, pipeline: { flow: 'local-catalog-for-you', retrieval: 'local-keyword' } },
    { type: 'done', title: page.title, usedCourses: page.sections.flatMap(section => section.courses.map(course => course.id)) }
  ]
}

function getProviderStreamErrorCode (err) {
  if (!(err instanceof TextGenerationError)) return undefined
  if (err.provider === 'ollama') return err.code
  if (err.provider === 'copilot') {
    if (err.code === 'COPILOT_AUTH_REQUIRED') return 'COPILOT_AUTH_REQUIRED'
    if (err.status === 429) return 'LLM_RATE_LIMITED'
    if (err.status === 503 && err.retryable) return 'LLM_TEMPORARILY_UNAVAILABLE'
    return err.code
  }
  if (err.status === 503 && err.retryable) return 'GEMINI_TEMPORARILY_UNAVAILABLE'
  if (err.status === 429) return 'GEMINI_RATE_LIMITED'
  return undefined
}

async function generateTextGenerationCopy (client) {
  const instruction = 'Create generic copy for a learning discovery page. You have no information about the learner, their activity, progress, courses, or search. Do not claim any such knowledge or name any topic or course. Return JSON with title, introduction, and suggestions. Suggestions is an array of 1 to 4 objects with a generic label and query.'
  const text = await client.generateContent({
    systemInstruction: { parts: [{ text: instruction }] },
    contents: [{ role: 'user', parts: [{ text: 'Write generic learning discovery page copy.' }] }],
    generationConfig: { responseMimeType: 'application/json' }
  })
  return validateOutput(text)
}

async function generatePage (personaId, query, options = {}) {
  const persona = personas.find(item => item.id === personaId)
  if (!persona) throw error(400, 'Choose a valid demo persona.')
  if (typeof query !== 'string' || query.length > 500) throw error(400, 'Query must be a string of at most 500 characters.')
  const client = createTextGenerationClient({ geminiOptions: options })

  const available = selectCourses(options.catalog || loadCatalog(), persona, query)
  const page = await generateTextGenerationCopy(client)
  return {
    title: page.title,
    introduction: page.introduction,
    sections: buildPersonaSections(persona, available),
    suggestions: page.suggestions
  }
}

function createServer ({ generate = generatePage, getContext = getMockLearnerContext, getPage = getMockLearnerPage, getCohort = getMockCohortDetail, getCourse = getMockCourseDetail, generateGuide = buildCompleteGuideEvents, streamGuide = streamCompleteGuideEvents, premiumWelcomeDependencies } = {}) {
  const allowedOrigins = new Set(['http://localhost:3000', 'http://127.0.0.1:3000'])
  const previewCompositions = new Map()
  return http.createServer(async (req, res) => {
    const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', Vary: 'Origin' }
    const send = (status, body) => {
      res.writeHead(status, headers)
      res.end(JSON.stringify(body))
    }
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || '')) return send(403, { error: 'Only localhost requests are allowed.' })
    const origin = req.headers.origin
    if (origin && !allowedOrigins.has(origin)) return send(403, { error: 'Origin is not allowed.' })
    if (origin) headers['Access-Control-Allow-Origin'] = origin
    let path
    try {
      path = new URL(req.url, 'http://localhost').pathname
    } catch {
      return send(400, { error: 'Invalid request path.' })
    }
    const premiumRoute = path.match(/^\/api\/mock\/learners\/(DEMO_USER_(?:\d{3}|01[1-4]_1))\/premium-hub(\/welcome)?$/)
    if (premiumRoute) {
      const method = premiumRoute[2] ? 'POST' : 'GET'
      if (req.method === 'OPTIONS') {
        headers['Access-Control-Allow-Methods'] = `${method}, OPTIONS`
        headers['Access-Control-Allow-Headers'] = 'Content-Type'
        return send(204)
      }
      if (req.method !== method) return send(405, { error: 'Method not allowed.' })
      try {
        if (!premiumRoute[2]) return send(200, getPremiumHubData(premiumRoute[1]))
        const controller = new AbortController()
        res.on('close', () => { if (!res.writableEnded) controller.abort() })
        const result = await personalizePremiumWelcome(premiumRoute[1], {
          ...premiumWelcomeDependencies, signal: controller.signal
        })
        if (controller.signal.aborted) return
        return send(200, result)
      } catch (error) {
        console.error('[premium-hub] Demo data could not be loaded.')
        return send(error.status === 404 ? 404 : 500, { error: 'Premium My Hub demo data is unavailable.' })
      }
    }
    if (path === '/api/generate') {
      if (req.method === 'OPTIONS') {
        headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS'
        headers['Access-Control-Allow-Headers'] = 'Content-Type'
        res.writeHead(204, headers)
        return res.end()
      }
      if (req.method !== 'POST') return send(405, { error: 'Method not allowed.' })
      if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
        return send(415, { error: 'Content-Type must be application/json.' })
      }
      let adaptiveCohorts = false
      try {
        const payload = await readJsonBody(req)
        if (Object.keys(payload).some(key => !['learnerId', 'query', 'context', 'profile', 'stream', 'capabilities', 'requiredSections', 'previewSession'].includes(key)) ||
          typeof payload.learnerId !== 'string' || !/^DEMO_USER_01[1-4](?:_1)?$/.test(payload.learnerId) ||
          (Object.hasOwn(payload, 'query') && (typeof payload.query !== 'string' || !payload.query.trim())) ||
          (payload.stream !== undefined && typeof payload.stream !== 'boolean') ||
          (payload.previewSession !== undefined && (typeof payload.previewSession !== 'string' ||
            !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(payload.previewSession) ||
            payload.stream !== true || !Object.hasOwn(payload, 'profile')))) {
          throw error(400, 'Supply a synthetic role learnerId and an optional query.')
        }
        const capabilities = validateGuideCapabilities(payload.capabilities)
        const requiredSections = validateRequiredGuideSections(payload.requiredSections)
        adaptiveCohorts = capabilities.includes(COHORT_PRESENTATION_CAPABILITY)
        const input = {
          learnerId: payload.learnerId,
          ...(Object.hasOwn(payload, 'query') ? { query: validateRecommendationQuery(payload.query) } : {}),
          ...(Object.hasOwn(payload, 'context') ? { context: validatePageContextHistory(payload.context) } : {}),
          ...(Object.hasOwn(payload, 'capabilities') ? { capabilities } : {}),
          ...(Object.hasOwn(payload, 'requiredSections') ? { requiredSections } : {})
        }
        if (Object.hasOwn(payload, 'profile')) {
          const roleContext = loadRoleContext(payload.learnerId)
          validateGuideProfile(payload.profile, roleContext.profileContext)
          input.roleContext = roleContext
        }
        if (payload.stream === true) {
          const cacheKey = payload.previewSession === undefined ? null
            : JSON.stringify([payload.previewSession, input.learnerId, input.query ?? null, capabilities, requiredSections])
          const cached = cacheKey ? previewCompositions.get(cacheKey) : undefined
          if (cached) {
            previewCompositions.delete(cacheKey)
            previewCompositions.set(cacheKey, cached)
          }
          const controller = new AbortController()
          res.on('close', () => { if (!res.writableEnded) controller.abort() })
          headers['Content-Type'] = 'application/x-ndjson; charset=utf-8'
          headers['X-Accel-Buffering'] = 'no'
          res.writeHead(200, headers)
          res.flushHeaders?.()
          try {
            const events = cached ?? streamGuide({ ...input, signal: controller.signal })
            const completed = []
            let size = 0
            for await (const event of events) {
              if (controller.signal.aborted) return
              const line = `${JSON.stringify(event)}\n`
              if (cacheKey && !cached) {
                completed.push(event)
                size += Buffer.byteLength(line)
                if (size > 6000000) throw new EdsPlanValidationError('The preview composition is too large to retain.')
              } else if (res.write(line) === false) {
                await require('node:events').once(res, 'drain', { signal: controller.signal })
              }
            }
            if (cacheKey && !cached) {
              if (completed.at(-1)?.type !== 'done') {
                throw new EdsPlanValidationError('The preview composition did not complete.')
              }
              if (!previewCompositions.has(cacheKey)) {
                if (previewCompositions.size >= 100) previewCompositions.delete(previewCompositions.keys().next().value)
                previewCompositions.set(cacheKey, structuredClone(completed))
              }
              for (const event of previewCompositions.get(cacheKey)) {
                if (controller.signal.aborted) return
                if (res.write(`${JSON.stringify(event)}\n`) === false) {
                  await require('node:events').once(res, 'drain', { signal: controller.signal })
                }
              }
            }
          } catch (err) {
            if (controller.signal.aborted) return
            const detail = err instanceof TextGenerationError || err instanceof EdsPlanValidationError
              ? err.message
              : 'Unexpected internal error.'
            console.error(`[complete-guide] stream:failed: ${detail}`)
            const providerCode = getProviderStreamErrorCode(err)
            res.write(`${JSON.stringify({
              type: 'error', message: 'Unable to generate the synthetic page.',
              ...(providerCode ? { code: providerCode }
                : err instanceof GuideReferenceError ? { code: 'GUIDE_INVALID_REFERENCE' }
                  : err instanceof GuideFormatError ? { code: 'GUIDE_INVALID_FORMAT' } : {})
            })}\n`)
          }
          return res.end()
        }
        const events = await generateGuide(input)
        headers['Content-Type'] = 'application/x-ndjson; charset=utf-8'
        res.writeHead(200, headers)
        return res.end(`${events.map(event => JSON.stringify(event)).join('\n')}\n`)
      } catch (err) {
        const recovery = adaptiveCohorts && Array.isArray(err.guideEvents) ? { events: err.guideEvents } : {}
        if (err.code === 'SYNTHETIC_PROFILE_MISMATCH') return send(400, { error: err.message, code: err.code })
        if ([400, 413].includes(err.status)) return send(err.status, { error: err.message, ...recovery })
        if (err.code === 'EDS_QUERY_INVALID') return send(400, { error: 'Invalid query.' })
        if (err.code === 'ROLE_LEARNER_UNKNOWN') return send(404, { error: 'Unknown synthetic role learner.' })
        if (err instanceof EdsPlanValidationError) return send(502, { error: 'The AI service returned an invalid guide response.', ...recovery })
        if (err instanceof TextGenerationError) {
          const status = [429, 503].includes(err.status) ? err.status : 502
          const label = err.provider === 'copilot' ? 'Copilot' : 'Gemini'
          return send(status, { error: `${label} guide generation is unavailable.`, ...recovery })
        }
        console.error('[complete-guide] generation:failed')
        return send(500, { error: 'Unable to generate the synthetic page.', ...recovery })
      }
    }
    const pageRoute = path.match(/^\/api\/mock\/learners\/([^/]+)\/page$/)
    if (pageRoute) {
      if (req.method === 'OPTIONS') {
        headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS'
        headers['Access-Control-Allow-Headers'] = 'Content-Type'
        res.writeHead(204, headers)
        return res.end()
      }
      if (req.method !== 'GET' && req.method !== 'POST') return send(405, { error: 'Method not allowed.' })
      let learnerId
      try {
        learnerId = decodeURIComponent(pageRoute[1])
      } catch {
        return send(400, { error: 'Invalid demo learner ID.' })
      }
      let query
      let pageContextHistory
      let mode
      if (req.method === 'POST') {
        if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
          return send(415, { error: 'Content-Type must be application/json.' })
        }
        try {
          const payload = await readJsonBody(req)
          if (Object.keys(payload).some(key => !['query', 'pageContextHistory', 'mode'].includes(key))) {
            throw error(400, 'Request may contain only query, pageContextHistory and mode.')
          }
          if (Object.hasOwn(payload, 'mode') && payload.mode !== 'synthetic-ai-content') throw error(400, 'Invalid page mode.')
          mode = payload.mode
          query = validateRecommendationQuery(payload.query)
          if (Object.hasOwn(payload, 'pageContextHistory')) {
            pageContextHistory = validatePageContextHistory(payload.pageContextHistory)
          }
        } catch (err) {
          if (err.status === 400 || err.status === 413) return send(err.status, { error: err.message })
          console.error('[mock-learner-page] request:failed')
          return send(500, { error: 'Unable to read the request.' })
        }
      }
      try {
        console.info(`[mock-learner-page] query:${req.method === 'POST' ? 'validated' : 'default'}`)
        const result = req.method === 'POST'
          ? await getPage(learnerId, { query, pageContextHistory, ...(mode === undefined ? {} : { mode }) })
          : await getPage(learnerId)
        return send(result.statusCode, result.body)
      } catch {
        console.error('[mock-learner-page] route:failed')
        return send(500, { error: 'Unable to generate the synthetic learner page.' })
      }
    }
    const detailRoute = path.match(/^\/api\/mock\/(cohorts|courses)\/([^/]+)$/)
    if (detailRoute) {
      if (req.method === 'OPTIONS') {
        headers['Access-Control-Allow-Methods'] = 'GET, OPTIONS'
        headers['Access-Control-Allow-Headers'] = 'Content-Type'
        res.writeHead(204, headers)
        return res.end()
      }
      if (req.method !== 'GET') return send(405, { error: 'Method not allowed.' })
      let detailId
      try {
        detailId = decodeURIComponent(detailRoute[2])
      } catch {
        return send(400, { error: 'Invalid route ID.' })
      }
      try {
        const result = await (detailRoute[1] === 'cohorts' ? getCohort : getCourse)(detailId)
        return send(result.statusCode, result.body)
      } catch {
        console.error('[mock-detail-pages] route:failed')
        return send(500, { error: 'Unable to load the synthetic detail page.' })
      }
    }
    const contextRoute = path.match(/^\/api\/mock\/learners\/([^/]+)\/context$/)
    if (req.method === 'OPTIONS' && (path === '/api/mock-for-you' || contextRoute)) {
      headers['Access-Control-Allow-Methods'] = contextRoute ? 'GET, OPTIONS' : 'GET, POST, OPTIONS'
      headers['Access-Control-Allow-Headers'] = 'Content-Type'
      res.writeHead(204, headers)
      return res.end()
    }
    if (path === '/health' && req.method === 'GET') return send(200, { status: 'ok', mode: 'synthetic-mock' })
    if (contextRoute) {
      if (req.method !== 'GET') return send(405, { error: 'Method not allowed.' })
      let learnerId
      try {
        learnerId = decodeURIComponent(contextRoute[1])
      } catch {
        return send(400, { error: 'Invalid demo learner ID.' })
      }
      try {
        const result = await getContext(learnerId)
        return send(result.statusCode, result.body)
      } catch {
        console.error('[mock-learner-context] route:failed')
        return send(500, { error: 'Unable to load the mock learner context.' })
      }
    }
    if (path !== '/api/mock-for-you') return send(404, { error: 'Not found.' })
    if (req.method === 'GET') return send(200, { personas: personas.map(({ id, label }) => ({ id, label })) })
    if (req.method !== 'POST') return send(405, { error: 'Method not allowed.' })
    try {
      const payload = await readJsonBody(req)
      const started = Date.now()
      const page = await generate(payload.personaId, payload.query)
      const generation = Date.now() - started
      const timings = { generation, total: 0 }
      const events = buildEvents(page, timings)
      timings.total = Date.now() - started
      return send(200, events)
    } catch (err) {
      return send(err.status || 500, { error: err.status ? err.message : 'Unable to generate the mock page.' })
    }
  })
}

function start () {
  const port = Number(process.env.MOCK_FOR_YOU_PORT || 9081)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('MOCK_FOR_YOU_PORT must be a valid TCP port.')
  const server = createServer()
  server.on('error', () => { console.error('Unable to start the local mock For You server.'); process.exitCode = 1 })
  server.listen(port, '127.0.0.1', () => console.log(`Synthetic mock For You API listening on http://127.0.0.1:${port}`))
  return server
}

if (require.main === module) start()

module.exports = { createServer, generatePage, getProviderStreamErrorCode, parseCatalog }
