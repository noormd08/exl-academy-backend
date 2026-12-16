/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const { readFileSync } = require('node:fs')
const path = require('node:path')
const textGeneration = require('../shared/text-generation')
const { TextGenerationError } = require('../shared/text-generation-error')
const registry = require('../eds-block-registry/registry')
const { resolveRolePrompt } = require('../mock-profile/prompts')
const { resolveMyHubAvailability, validateRecommendationQuery } = require('../eds-block-planner/availability')
const { validateMyHubLayoutPlan, EdsPlanValidationError } = require('../eds-block-planner/validation')
const { DEFAULT_BLOCKS } = require('../shared/default-blocks')
const { validatePageContextHistory, projectRecentPages } = require('../mock-learner-page/page-context')
const { buildCandidates } = require('./candidates')

const BLOCK_GUIDE = readFileSync(path.join(__dirname, '../../docs/exl-academy-ai-block-guide.md'), 'utf8')
const MAX_RESPONSE = 30000
const MAX_RECOMMENDATIONS = 6
const SUPPORTED_OPTIONAL_BLOCKS = Object.freeze([
  'cards', 'columns', 'learning-stats', 'continue-learning', 'explore-categories',
  'skills-development', 'achievements'
])
const ROLE_BLOCKS = Object.freeze({
  'business-user': SUPPORTED_OPTIONAL_BLOCKS,
  developer: SUPPORTED_OPTIONAL_BLOCKS,
  administrator: SUPPORTED_OPTIONAL_BLOCKS,
  'business-leader': SUPPORTED_OPTIONAL_BLOCKS
})
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const fields = (value, names) => isRecord(value) && Object.keys(value).length === names.length &&
  names.every(name => Object.hasOwn(value, name))
const fail = message => { throw new EdsPlanValidationError(message) }

function validateExplanation (explanation, candidate, evidence) {
  if (!fields(explanation, ['text', 'evidenceRefs']) || typeof explanation.text !== 'string' ||
    explanation.text.trim() !== explanation.text || explanation.text.length < 1 || explanation.text.length > 200 ||
    /[<>]|\bhttps?:|www\./i.test(explanation.text) ||
    [...explanation.text].some(char => char.charCodeAt(0) < 32)) {
    fail('Explanation must be bounded plain text.')
  }
  if (!Array.isArray(explanation.evidenceRefs) || explanation.evidenceRefs.length < 1 ||
    explanation.evidenceRefs.length > 3 || new Set(explanation.evidenceRefs).size !== explanation.evidenceRefs.length) {
    fail('Explanation requires distinct evidence references.')
  }
  const resolved = explanation.evidenceRefs.map(ref => evidence.get(ref))
  if (resolved.some(item => !item || (item.kind === 'catalog' && item.ref !== candidate.evidenceRef))) {
    fail('Explanation references unavailable evidence.')
  }
  return { text: explanation.text, evidence: resolved.map(({ kind, text }) => ({ kind, text })) }
}

function validateAiResponse (text, role, availableBlocks, candidates) {
  if (typeof text !== 'string' || text.length > MAX_RESPONSE) fail('Invalid AI-content response size.')
  let response
  try { response = JSON.parse(text) } catch { fail('AI-content response must be JSON.') }
  if (!fields(response, ['schemaVersion', 'role', 'sections']) || response.schemaVersion !== 1 ||
    response.role !== role || !Array.isArray(response.sections)) fail('Invalid AI-content response envelope.')
  const names = response.sections.map(section => section?.block)
  validateMyHubLayoutPlan({ schemaVersion: 1, blocks: names }, availableBlocks)
  if (new Set(names).size !== names.length) fail('AI-content sections must not repeat.')
  const discovery = new Map(candidates.discovery.map(item => [item.ref, item]))
  const started = new Map(candidates.started.map(item => [item.ref, item]))
  const evidence = new Map(candidates.evidence.map(item => [item.ref, item]))
  let recommendations
  let continuation = { order: [], highlight: null }
  for (const section of response.sections) {
    if (!fields(section, ['block', 'variant', 'items', 'highlight']) || section.variant !== 'standard' ||
      !Array.isArray(section.items)) fail('Invalid section contract or unsupported variant.')
    if (section.block === 'recommended-learnings') {
      if (section.highlight !== null || section.items.length > MAX_RECOMMENDATIONS ||
        (discovery.size > 0 && section.items.length === 0)) fail('Invalid recommendation selection budget.')
      const seen = new Set()
      recommendations = section.items.map(item => {
        if (!fields(item, ['ref', 'explanation']) || !discovery.has(item.ref) || seen.has(item.ref)) {
          fail('Invalid or duplicate recommendation reference.')
        }
        seen.add(item.ref)
        const candidate = discovery.get(item.ref)
        return { loId: candidate.loId, explanation: validateExplanation(item.explanation, candidate, evidence) }
      })
    } else if (section.block === 'continue-learning') {
      if (section.items.length !== started.size) fail('Every started course must remain visible.')
      const seen = new Set()
      const order = section.items.map(item => {
        if (!fields(item, ['ref']) || !started.has(item.ref) || seen.has(item.ref)) {
          fail('Invalid or duplicate started-course reference.')
        }
        seen.add(item.ref)
        return started.get(item.ref).loId
      })
      if ((started.size && !started.has(section.highlight)) || (!started.size && section.highlight !== null)) {
        fail('Invalid started-course highlight.')
      }
      continuation = { order, highlight: section.highlight === null ? null : started.get(section.highlight).loId }
    } else if (section.items.length || section.highlight !== null) {
      fail('This section does not accept model-authored item selections.')
    }
  }
  return { blocks: names, recommendations, continuation }
}

async function generateAiContent ({ profileContext, learnerContext, query, pageContextHistory }, {
  createClient = textGeneration.createTextGenerationClient
} = {}) {
  const validatedQuery = validateRecommendationQuery(query)
  const history = pageContextHistory === undefined ? undefined : validatePageContextHistory(pageContextHistory)
  const availability = resolveMyHubAvailability({ learnerContext })
  if (!Object.hasOwn(ROLE_BLOCKS, profileContext.role)) fail('Unsupported role.')
  const availableBlocks = availability.availableBlocks.filter(name => ROLE_BLOCKS[profileContext.role].includes(name))
  const candidates = buildCandidates(profileContext, learnerContext)
  const summary = learnerContext.summary.overall
  const rolePrompt = resolveRolePrompt(profileContext, {
    learningContext: { enrolled: summary.enrolled, started: summary.started, completed: summary.completed },
    userQuery: validatedQuery
  })
  const blocks = [...DEFAULT_BLOCKS.slice(1), ...availableBlocks]
  const descriptors = blocks.map(name => {
    const descriptor = registry.getBlockByName(name)
    return { name, description: descriptor.description, variant: 'standard' }
  })
  const candidateProjection = items => items.map(({
    ref, title, description, category, skills, evidenceRef, state, progressPercent
  }) => ({
    ref, title, description, ...(category ? { category } : {}), ...(skills ? { skills } : {}), evidenceRef,
    ...(state === undefined ? {} : { state, progressPercent })
  }))
  const request = {
    systemInstruction: { parts: [{ text: `${rolePrompt.systemInstruction}
The normalized role for this request is "${profileContext.role}".
${BLOCK_GUIDE}` }] },
    contents: [{ role: 'user', parts: [{ text: JSON.stringify({
      roleQuery: rolePrompt.roleQuery,
      explicitUserQuery: rolePrompt.userQuery,
      eligibleBlocks: descriptors,
      requiredBlocks: DEFAULT_BLOCKS.slice(1),
      candidates: { discovery: candidateProjection(candidates.discovery), started: candidateProjection(candidates.started) },
      evidence: candidates.evidence,
      ...(history === undefined ? {} : { recentPages: projectRecentPages(history).map(page => ({
        pageType: page.pageType, ...(page.title ? { title: page.title } : {}),
        ...(page.topics ? { topics: page.topics } : {})
      })) })
    }) }] }],
    generationConfig: { responseMimeType: 'application/json' }
  }
  const { provider, model } = textGeneration.getTextGenerationConfig()
  console.info(`[ai-content] role=${profileContext.role} roleStatus=${profileContext.roleStatus} prompt=${rolePrompt.promptId}:v1 query=${rolePrompt.promptId}:v1 provider=${provider} model=${model} discovery=${candidates.discovery.length} started=${candidates.started.length} eligible=${blocks.join(',')}`)
  let client
  try {
    client = createClient()
    if (!client || typeof client.generateContent !== 'function') throw new Error('Invalid client')
  } catch (error) {
    if (error instanceof TextGenerationError) throw error
    const label = { copilot: 'Copilot', ollama: 'Ollama', gemini: 'Gemini' }[provider]
    throw new TextGenerationError(provider, 503, `${label} client is unavailable.`)
  }
  let result
  try {
    result = await client.generateContent(request)
  } catch (error) {
    if (error instanceof TextGenerationError) throw error
    const label = { copilot: 'Copilot', ollama: 'Ollama', gemini: 'Gemini' }[provider]
    throw new TextGenerationError(provider, 502, `${label} could not generate AI content.`)
  }
  return validateAiResponse(result, profileContext.role, availableBlocks, candidates)
}

module.exports = { generateAiContent, validateAiResponse, MAX_RESPONSE, MAX_RECOMMENDATIONS }
