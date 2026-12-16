/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const { readFileSync } = require('node:fs')
const { randomBytes } = require('node:crypto')
const path = require('node:path')
const textGeneration = require('../shared/text-generation')
const { TextGenerationError } = require('../shared/text-generation-error')
const { resolveRolePrompt, buildDefaultRoleQuery } = require('../mock-profile/prompts')
const { validateRecommendationQuery } = require('../eds-block-planner/availability')
const { EdsPlanValidationError } = require('../eds-block-planner/validation')
const { GuideSectionStream, GuideFormatError } = require('./section-stream')
const { buildCandidates } = require('./candidates')
const { loadDetailData } = require('../mock-detail-pages/api')
const { validatePageContextHistory, projectRecentPages } = require('../mock-learner-page/page-context')
const { buildSuggestedCohortsData } = require('../shared/default-blocks')
const { buildLearningCollections } = require('../shared/learning-collections')
const {
  buildLearningStatsData, buildSkillsDevelopmentData, buildExploreCategoriesData,
  buildAchievementsData, buildLearningPathData
} = require('../eds-block-orchestrator/learning-handlers')

const GUIDE = readFileSync(path.join(__dirname, '../../docs/EXL_Academy_Complete_Block_Guide.md'), 'utf8')
const ROLE_GUIDANCE_START = '## 2. Learner context and role-aware block selection'
const ROLE_GUIDANCE_END = '## 3. Shared EDS row/cell and content-item language'
const SELECTION_GUIDANCE_START = '## Appendix D — Selection-only streaming contract'
const roleStart = GUIDE.indexOf(ROLE_GUIDANCE_START)
const roleEnd = GUIDE.indexOf(ROLE_GUIDANCE_END)
const selectionStart = GUIDE.indexOf(SELECTION_GUIDANCE_START)
const outputStart = GUIDE.indexOf('Return one JSON object per section, separated by a line containing only `===`.', selectionStart)
const outputEnd = GUIDE.indexOf('If selecting Continue Learning,', outputStart)
if (roleStart < 0 || roleEnd <= roleStart || selectionStart <= roleEnd || outputStart < 0 || outputEnd <= outputStart) {
  throw new Error('The complete block guide is missing its selection guidance.')
}
const SELECTION_GUIDE = `${GUIDE.slice(roleStart, roleEnd)}\n${GUIDE.slice(selectionStart)}`
const STRUCTURED_SELECTION_GUIDE = `${GUIDE.slice(roleStart, roleEnd)}\n${GUIDE.slice(selectionStart, outputStart)}
Return one JSON object with a "sections" array. Each section has exactly "block" and "tokens".
Copy each token exactly from the candidate's "token" field in the candidate array named by
the selected block's descriptor. Never copy a "ref", invent a token, add text or use ===.
${GUIDE.slice(outputEnd)}`
const MAX_RESPONSE_LENGTH = 30000
const MAX_SECTIONS = 5
const GUIDE_BLOCKS = Object.freeze({
  'recommended-learnings': { candidateSource: 'discovery' },
  'recommended-learning': { candidateSource: 'discovery' },
  'continue-learning': { candidateSource: 'started' },
  'suggested-cohorts': { candidateSource: 'cohorts' },
  'personalized-learning-paths': { candidateSource: 'programs' },
  'learning-stats': { candidateSource: 'metrics' },
  'skills-development': { candidateSource: 'skills' },
  'explore-categories': { candidateSource: 'categories' },
  achievements: { candidateSource: 'achievements' },
  'learning-path': { candidateSource: 'paths' }
})
const opaqueRef = () => `ref:${randomBytes(16).toString('hex')}`
function publicCandidate (value) {
  if (Array.isArray(value)) return value.map(publicCandidate)
  if (!value || typeof value !== 'object') return value
  return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !['id', 'loId', 'certificateId'].includes(key))
    .map(([key, item]) => [key, publicCandidate(item)]))
}

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const onlyFields = (value, names) => Object.keys(value).every(name => names.includes(name))
const fail = message => { throw new EdsPlanValidationError(message) }

class GuideReferenceError extends EdsPlanValidationError {
  constructor (block) {
    super(`Guide item reference is unavailable for block ${block}.`)
    this.block = block
  }
}

function projectCandidate ({ ref, title, description, category, skills, state, progressPercent }) {
  return {
    ref, token: `{{candidate:${ref}}}`, title, description,
    ...(category === undefined ? {} : { category }),
    ...(skills === undefined ? {} : { skills }),
    ...(state === undefined ? {} : { state, progressPercent })
  }
}

function buildGuideRequest ({ profileContext, learnerContext, query, context }) {
  const candidates = buildCandidates(profileContext, learnerContext)
  const counts = learnerContext.summary.overall
  const rolePrompt = resolveRolePrompt(profileContext, {
    learningContext: { enrolled: counts.enrolled, started: counts.started, completed: counts.completed },
    selectionOnly: true,
    ...(query === undefined ? {} : { userQuery: validateRecommendationQuery(query) })
  })
  const tokenMap = new Map()
  const projections = {}
  function add (block, items, keyFor = () => opaqueRef()) {
    const { candidateSource: name } = GUIDE_BLOCKS[block]
    projections[name] = items.map(item => {
      const ref = keyFor(item)
      const source = { ref, loId: item.loId ?? ref, item: structuredClone(item) }
      tokenMap.set(`${block}:{{candidate:${ref}}}`, source)
      return { ...publicCandidate(item), ref, token: `{{candidate:${ref}}}` }
    })
  }
  for (const [block, items] of [
    ['recommended-learnings', candidates.discovery],
    ['recommended-learning', candidates.discovery],
    ['continue-learning', candidates.started]
  ]) {
    for (const candidate of items) {
      const source = learnerContext.catalog.courses.find(item => item.id === candidate.loId)
      if (!source) fail('A candidate is missing its source course.')
      const resolved = {
        ref: candidate.ref,
        loId: source.id,
        catalogItem: structuredClone(source),
        ...(candidate.state === undefined ? {} : {
          state: candidate.state, progressPercent: candidate.progressPercent
        })
      }
      tokenMap.set(`${block}:{{candidate:${candidate.ref}}}`, resolved)
    }
  }
  const details = loadDetailData()
  add('suggested-cohorts', buildSuggestedCohortsData(details).items)
  add('personalized-learning-paths',
    buildLearningCollections(learnerContext, [], details)['personalized-learning-paths'].items)
  add('learning-stats', buildLearningStatsData({ learnerContext }).data.items.filter(item => item.value !== null),
    item => item.metric)
  const skills = buildSkillsDevelopmentData({ learnerContext })
  add('skills-development', skills.status === 'ready' ? skills.data.items : [])
  add('explore-categories',
    buildExploreCategoriesData({ learnerContext }).data.items.filter(item => item.courseCount > 0),
    item => item.category)
  const awards = buildAchievementsData({ learnerContext })
  add('achievements', awards.status === 'ready' ? awards.data.items : [])
  const path = buildLearningPathData({ learnerContext })
  add('learning-path', path.status === 'ready' ? [{ items: path.data.items }] : [])
  const candidateSources = {
    discovery: candidates.discovery,
    started: candidates.started,
    ...projections
  }
  const availableBlocks = Object.entries(GUIDE_BLOCKS)
    .filter(([, descriptor]) => candidateSources[descriptor.candidateSource]?.length > 0)
    .map(([block]) => block)
  const candidateTokensByBlock = Object.fromEntries(availableBlocks.map(block => [
    block,
    [...tokenMap.keys()]
      .filter(key => key.startsWith(`${block}:`))
      .map(key => key.slice(block.length + 1))
  ]))
  const input = {
    schemaVersion: 1,
    role: profileContext.role,
    profileInterests: {
      interests: profileContext.interests,
      industryInterests: profileContext.industryInterests,
      learningInterests: profileContext.learningInterests
    },
    roleQuery: rolePrompt.roleQuery,
    ...(query === undefined
      ? { defaultQuery: buildDefaultRoleQuery(profileContext) }
      : { explicitUserQuery: rolePrompt.userQuery }),
    ...(context === undefined ? {} : { recentPages: projectRecentPages(validatePageContextHistory(context)) }),
    availableBlocks,
    blockDescriptors: availableBlocks.map(name => ({
      name, repeatable: false, candidateSource: GUIDE_BLOCKS[name].candidateSource,
      ...(name === 'continue-learning' ? { allowItemOrdering: true } : {})
    })),
    requiredBlocks: [],
    maxInstances: MAX_SECTIONS,
    candidates: {
      discovery: candidates.discovery.map(projectCandidate),
      started: candidates.started.map(projectCandidate),
      ...projections
    }
  }
  const request = {
    systemInstruction: { parts: [{ text: `${rolePrompt.systemInstruction}\nUse the selection-only contract below; do not generate headings or explanations. The listed blocks are implemented templates, not a claim that data is available. Assess each descriptor's candidateSource in candidates and do not select a block if its candidate array is empty.\n${SELECTION_GUIDE}` }] },
    contents: [{ role: 'user', parts: [{ text: JSON.stringify(input) }] }],
    generationConfig: { responseMimeType: 'text/plain' }
  }
  return { request, role: profileContext.role, availableBlocks, candidateTokensByBlock, tokenMap }
}

function resolveGuideSection (section, context) {
  if (!isRecord(section)) throw new GuideFormatError('Guide section must be an object.')
  if (!onlyFields(section, ['block', 'rows'])) throw new GuideFormatError('Guide section contains unsupported fields.')
  if (!context.availableBlocks.includes(section.block)) throw new GuideFormatError('Guide section uses an unavailable block.')
  if (!Array.isArray(section.rows)) throw new GuideFormatError('Guide section rows must be an array.')
  if (!section.rows.length) throw new GuideFormatError('Guide section rows must not be empty.')
  const items = section.rows.map(row => {
    const pending = [row]
    const tokens = []
    while (pending.length) {
      const current = pending.pop()
      if (Array.isArray(current)) pending.push(...current)
      else if (isRecord(current) && current.type === 'token' &&
        typeof current.value === 'string') tokens.push(current.value)
      else if (isRecord(current)) pending.push(...Object.values(current))
      else if (typeof current === 'string' &&
        (current.startsWith('{{candidate:') && current.endsWith('}}') || current.startsWith('ref:'))) {
        tokens.push(current)
      }
    }
    if (tokens.length !== 1) {
      throw new GuideFormatError(`A guide row must contain exactly one candidate token (found ${tokens.length}).`)
    }
    const token = tokens[0]
    const resolved = context.tokenMap.get(`${section.block}:${token}`) ??
      context.tokenMap.get(`${section.block}:{{candidate:${token}}}`)
    if (!resolved) throw new GuideReferenceError(section.block)
    return structuredClone(resolved)
  })
  return { block: section.block, items }
}

function resolveGuideResponse (text, context) {
  if (typeof text !== 'string' || text.length > MAX_RESPONSE_LENGTH) fail('Invalid guide response size.')
  const parser = new GuideSectionStream()
  const sections = [...parser.feed(text), parser.finish()].map(section => resolveGuideSection(section, context))
  return { schemaVersion: 1, role: context.role, sections }
}

function structuredGuideRequest (context) {
  const original = context.request
  const instruction = original.systemInstruction.parts[0].text
  if (!instruction.includes(SELECTION_GUIDE)) throw new Error('The guide selection instructions are missing.')
  return {
    ...original,
    systemInstruction: {
      parts: [{ text: instruction.replace(SELECTION_GUIDE, STRUCTURED_SELECTION_GUIDE) }]
    },
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          sections: {
            type: 'ARRAY', minItems: 1, maxItems: MAX_SECTIONS,
            items: {
              type: 'OBJECT',
              properties: {
                block: { type: 'STRING', enum: context.availableBlocks },
                tokens: { type: 'ARRAY', minItems: 1, maxItems: 50, items: { type: 'STRING' } }
              },
              required: ['block', 'tokens'],
              additionalProperties: false
            }
          }
        },
        required: ['sections'],
        additionalProperties: false
      }
    }
  }
}

function resolveStructuredGuideResponse (text, context) {
  if (typeof text !== 'string' || text.length > MAX_RESPONSE_LENGTH) {
    throw new GuideFormatError('Invalid structured guide response size.')
  }
  let result
  try {
    result = JSON.parse(text)
  } catch {
    throw new GuideFormatError('The structured guide response is invalid JSON.')
  }
  if (!isRecord(result) || !onlyFields(result, ['sections']) ||
      !Array.isArray(result.sections) || !result.sections.length || result.sections.length > MAX_SECTIONS) {
    throw new GuideFormatError('The structured guide response requires one to five sections.')
  }
  const sections = result.sections.map(section => {
    if (!isRecord(section) || !onlyFields(section, ['block', 'tokens']) ||
        !Array.isArray(section.tokens) || !section.tokens.length || section.tokens.length > 50 ||
        section.tokens.some(token => typeof token !== 'string')) {
      throw new GuideFormatError('The structured guide section requires a block and candidate tokens.')
    }
    return resolveGuideSection({
      block: section.block,
      rows: section.tokens.map(value => [[{ type: 'token', value }]])
    }, context)
  })
  return { schemaVersion: 1, role: context.role, sections }
}

async function generateCompleteGuideContent (input, { createClient = textGeneration.createTextGenerationClient } = {}) {
  const context = buildGuideRequest(input)
  let client
  try {
    client = createClient()
    if (!client || typeof client.generateContent !== 'function') throw new Error('Invalid client')
  } catch (error) {
    if (error instanceof TextGenerationError) throw error
    const provider = textGeneration.getTextGenerationConfig().provider
    const label = { copilot: 'Copilot', ollama: 'Ollama', gemini: 'Gemini' }[provider]
    throw new TextGenerationError(provider, 503, `${label} client is unavailable.`)
  }
  let response
  try {
    response = await client.generateContent(client.guideOutputFormat === 'structured'
      ? structuredGuideRequest(context) : context.request)
  } catch (error) {
    if (error instanceof TextGenerationError) throw error
    const provider = textGeneration.getTextGenerationConfig().provider
    const label = { copilot: 'Copilot', ollama: 'Ollama', gemini: 'Gemini' }[provider]
    throw new TextGenerationError(provider, 502, `${label} could not generate guide content.`)
  }
  return client.guideOutputFormat === 'structured'
    ? resolveStructuredGuideResponse(response, context) : resolveGuideResponse(response, context)
}

module.exports = {
  GUIDE_BLOCKS, GuideReferenceError, buildGuideRequest, resolveGuideSection,
  resolveGuideResponse, structuredGuideRequest, resolveStructuredGuideResponse, generateCompleteGuideContent
}
