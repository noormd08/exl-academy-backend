/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const { readFileSync } = require('node:fs')
const { randomBytes } = require('node:crypto')
const path = require('node:path')
const nunjucks = require('nunjucks')
const textGeneration = require('../shared/text-generation')
const { TextGenerationError } = require('../shared/text-generation-error')
const { resolveRolePrompt, buildDefaultRoleQuery } = require('../mock-profile/prompts')
const { validateRecommendationQuery } = require('../eds-block-planner/availability')
const { EdsPlanValidationError } = require('../eds-block-planner/validation')
const { GuideSectionStream, GuideFormatError } = require('./section-stream')
const { buildCandidates } = require('./candidates')
const { eligibleCohortIds } = require('../mock-profile/cohort-activity')
const { loadDetailData } = require('../mock-detail-pages/api')
const { validatePageContextHistory, projectRecentPages } = require('../mock-learner-page/page-context')
const { buildSuggestedCohortsData } = require('../shared/default-blocks')
const { buildLearningCollections } = require('../shared/learning-collections')
const {
  buildLearningStatsData, buildSkillsDevelopmentData, buildExploreCategoriesData,
  buildAchievementsData, buildLearningPathData
} = require('../eds-block-orchestrator/learning-handlers')

const GUIDE_TEMPLATE = readFileSync(path.join(__dirname, '../../docs/exl-block-guide.njk'), 'utf8')
const guideEnvironment = new nunjucks.Environment(null, { autoescape: false, throwOnUndefined: true })
function renderGuide ({ roleInstruction, promptInput }, mode, responseSchema) {
  return guideEnvironment.renderString(GUIDE_TEMPLATE, {
    roleInstruction, role: promptInput.role, blockDescriptors: promptInput.blockDescriptors,
    maxInstances: promptInput.maxInstances, mode, responseSchema, knownDeliveryFormats: KNOWN_DELIVERY_FORMATS,
    requiredSections: promptInput.requiredSections ?? []
  })
}
const MAX_RESPONSE_LENGTH = 30000
const MAX_SECTIONS = 5
const KNOWN_DELIVERY_FORMATS = Object.freeze(['On-Demand', 'VILT', 'Instructor-Led', 'Blended'])
const COHORT_PRESENTATION_CAPABILITY = 'suggestedCohortsPresentationV1'
const PREMIUM_HUB_REQUIRED_SECTIONS = Object.freeze([
  'suggested-cohorts',
  'continue-learning',
  'recommended-learnings',
  'personalized-learning-paths'
])
const ADAPTIVE_PRESENTATIONS = Object.freeze({
  'continue-learning': {
    capability: 'continueLearningPresentationV1',
    keys: ['progress-grid', 'resume-list', 'featured-progress', 'resume-hero', 'scrolling-row']
  },
  'recommended-learning': {
    capability: 'recommendedLearningPresentationV1',
    keys: ['discovery-grid', 'featured-discovery', 'format-shelves', 'compact-list']
  },
  'learning-path': {
    capability: 'learningPathPresentationV1',
    keys: ['guided-timeline', 'compact-stepper']
  },
  'recommended-learnings': {
    capability: 'recommendedLearningsPresentationV1',
    keys: ['mixed-shelf', 'featured-shelf', 'role-shelf', 'single-recommendation']
  },
  'personalized-learning-paths': {
    capability: 'personalizedLearningPathsPresentationV1',
    keys: ['status-grouped', 'continue-path-hero', 'path-list', 'single-path', 'title-led-tiles']
  }
})
const COHORT_PRESENTATION_COUNTS = Object.freeze({
  'featured-stack': [4],
  'compact-grid': [4],
  'wide-pair': [2],
  spotlight: [1],
  'comparison-table': [2, 3]
})
const GUIDE_BLOCKS = Object.freeze({
  'recommended-learnings': { candidateSource: 'discovery' },
  'recommended-learning': { candidateSource: 'courseDiscovery' },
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

function validateGuideCapabilities (value) {
  if (value === undefined) return []
  const allowed = [COHORT_PRESENTATION_CAPABILITY, ...Object.values(ADAPTIVE_PRESENTATIONS).map(item => item.capability)]
  if (!Array.isArray(value) || value.length > allowed.length ||
    new Set(value).size !== value.length || value.some(item => !allowed.includes(item))) {
    const error = new EdsPlanValidationError('Unsupported Complete-guide capabilities.')
    error.status = 400
    throw error
  }
  return [...value]
}

function validateRequiredGuideSections (value) {
  if (value === undefined) return []
  if (!Array.isArray(value) || value.length > PREMIUM_HUB_REQUIRED_SECTIONS.length ||
    new Set(value).size !== value.length ||
    value.some(item => !PREMIUM_HUB_REQUIRED_SECTIONS.includes(item))) {
    const error = new EdsPlanValidationError('Unsupported required guide sections.')
    error.status = 400
    throw error
  }
  return [...value]
}

function buildCohortSelection (items, details, metadata) {
  const products = new Map()
  if (metadata !== undefined) {
    if (!isRecord(metadata) || !onlyFields(metadata, ['schemaVersion', 'demoOnly', 'source', 'productsByCohort']) ||
      metadata.schemaVersion !== 1 || metadata.demoOnly !== true || metadata.source !== 'synthetic-demo' ||
      !isRecord(metadata.productsByCohort)) fail('Invalid synthetic cohort presentation metadata.')
    for (const [id, values] of Object.entries(metadata.productsByCohort)) {
      if (!details.cohorts.has(id) || !Array.isArray(values) || values.length > 20 ||
        values.some(value => typeof value !== 'string' || !value.trim() || value !== value.trim() ||
          value.length > 120 || /[<>\r\n]/.test(value)) ||
        new Set(values).size !== values.length) fail('Invalid explicit cohort product associations.')
      products.set(id, [...values])
    }
  }
  const productCounts = new Map()
  for (const item of items) {
    for (const product of products.get(item.id) ?? []) {
      productCounts.set(product, (productCounts.get(product) ?? 0) + 1)
    }
  }
  const presentations = Object.entries(COHORT_PRESENTATION_COUNTS)
    .filter(([key, counts]) => items.length >= counts[0] &&
      (key !== 'comparison-table' || [...productCounts.values()].some(count => count >= 2)))
    .map(([key]) => key)
  return { eligibleCohorts: structuredClone(items), products, presentations }
}

function readGuideSection (section) {
  const { items } = section
  const ids = new Set()
  if (!Array.isArray(items) || !items.length) fail('A selected guide block requires source items.')
  for (const item of items) {
    if (ids.has(item.ref)) fail('Invalid or duplicate guide item.')
    ids.add(item.ref)
  }
  if (section.block === 'learning-path' && items.length !== 1) fail('Select one explicit learning path.')
  if (['recommended-learning', 'recommended-learnings'].includes(section.block) && items.length > 6) {
    fail('Select at most six recommendations.')
  }
  return { items }
}

function validateCohortPresentation (key, items, context) {
  const selection = context.cohortSelection
  if (!selection.presentations.includes(key) || !COHORT_PRESENTATION_COUNTS[key]?.includes(items.length)) {
    throw new GuideFormatError('Invalid cohort presentation or selected cohort count.')
  }
  if (key === 'comparison-table') {
    const common = (selection.products.get(items[0].item.id) ?? [])
      .filter(product => items.every(source => selection.products.get(source.item.id)?.includes(product)))
    if (!common.length) throw new GuideFormatError('Comparison requires a shared recorded product.')
  }
  return {
    key,
    ...(key === 'featured-stack' ? { featuredCohortId: items[0].item.id } : {})
  }
}

function guideSelectionResult (context, readSections) {
  try {
    const sections = readSections()
    const selectedBlocks = new Set(sections.map(section => section.block))
    for (const block of context.requiredSections) {
      if (!selectedBlocks.has(block)) fail(`The guide response omitted eligible section ${block}.`)
    }
    return {
      schemaVersion: 1, role: context.role, sections,
      ...(context.cohortSelection
        ? { cohortCandidates: structuredClone(context.cohortSelection.eligibleCohorts) } : {})
    }
  } catch (error) {
    if (context.cohortSelection && error instanceof EdsPlanValidationError) {
      error.cohortCandidates = structuredClone(context.cohortSelection.eligibleCohorts)
    }
    throw error
  }
}

function projectCandidate ({ ref, title, description, category, skills, state, progressPercent, deliveryFormat }) {
  return {
    ref, token: `{{candidate:${ref}}}`, kind: 'course', title, description,
    ...(category === undefined ? {} : { category }),
    ...(skills === undefined ? {} : { skills }),
    ...(deliveryFormat === undefined ? {} : { deliveryFormat }),
    ...(state === undefined ? {} : { state, progressPercent })
  }
}

function buildGuideRequest ({ profileContext, learnerContext, query, context, capabilities, requiredSections }, {
  loadDetails = loadDetailData, cohortPresentationMetadata, cohortInventory
} = {}) {
  const requestedCapabilities = validateGuideCapabilities(capabilities)
  const requestedRequiredSections = validateRequiredGuideSections(requiredSections)
  const adaptive = requestedCapabilities.includes(COHORT_PRESENTATION_CAPABILITY)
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
  const details = loadDetails()
  const cohorts = buildSuggestedCohortsData(details)
  const eligibleRecommendations = eligibleCohortIds(learnerContext.learner.id, details, cohortInventory)
  const recommendationCohorts = cohorts.items.filter(item => eligibleRecommendations.has(item.id)).map(item => {
    const ref = opaqueRef()
    tokenMap.set(`recommended-learnings:{{candidate:${ref}}}`, {
      ref, kind: 'cohort', loId: `cohort:${item.id}`, item: structuredClone(item)
    })
    return { ...publicCandidate(item), kind: 'cohort', ref, token: `{{candidate:${ref}}}` }
  })
  const cohortSelection = adaptive ? buildCohortSelection(cohorts.items, details, cohortPresentationMetadata) : undefined
  add('suggested-cohorts', cohorts.items)
  if (cohortSelection) {
    projections.cohorts.forEach((candidate, index) => {
      const products = cohortSelection.products.get(cohorts.items[index].id)
      if (products) candidate.products = [...products]
    })
  }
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
  if (requestedCapabilities.includes(ADAPTIVE_PRESENTATIONS['learning-path'].capability)) {
    projections.paths = projections.paths.map(({ ref, token, items }) => ({
      ref, token, kind: 'learning-path', stepCount: items.filter(item => item.kind !== 'summary').length
    }))
  }
  const candidateSources = {
    discovery: [...candidates.discovery, ...recommendationCohorts],
    courseDiscovery: candidates.discovery,
    started: candidates.started,
    ...projections
  }
  const availableBlocks = Object.entries(GUIDE_BLOCKS)
    .filter(([, descriptor]) => candidateSources[descriptor.candidateSource]?.length > 0)
    .map(([block]) => block)
  const eligibleRequiredSections = requestedRequiredSections.filter(block => availableBlocks.includes(block))
  const adaptivePresentations = Object.fromEntries(Object.entries(ADAPTIVE_PRESENTATIONS)
    .filter(([block, spec]) => availableBlocks.includes(block) && requestedCapabilities.includes(spec.capability)))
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
    profileSkills: profileContext.skills,
    productPreferences: profileContext.productPreferences,
    learnerActivity: {
      enrolled: counts.enrolled,
      started: counts.started,
      completed: counts.completed
    },
    roleQuery: rolePrompt.roleQuery,
    ...(query === undefined
      ? { defaultQuery: buildDefaultRoleQuery(profileContext) }
      : { explicitUserQuery: rolePrompt.userQuery }),
    ...(context === undefined ? {} : { recentPages: projectRecentPages(validatePageContextHistory(context)) }),
    availableBlocks,
    ...(eligibleRequiredSections.length ? { requiredSections: eligibleRequiredSections } : {}),
    blockDescriptors: availableBlocks.map(name => ({
      name, repeatable: false, candidateSource: GUIDE_BLOCKS[name].candidateSource,
      ...(name === 'continue-learning' ? { allowItemOrdering: true } : {}),
      ...(adaptivePresentations[name]
        ? { presentationOptions: adaptivePresentations[name].keys.map(key => ({ key })) } : {}),
      ...(name === 'suggested-cohorts' && cohortSelection
        ? {
            presentationOptions: cohortSelection.presentations.map(key => ({
              key, selectedCounts: COHORT_PRESENTATION_COUNTS[key],
              ...(key === 'featured-stack' ? { featuredTokenIndex: 0 } : {}),
              ...(key === 'comparison-table' ? { requiresSharedProduct: true } : {})
            }))
          } : {})
    })),
    requiredBlocks: ['personalized-hero-carousel'],
    maxInstances: MAX_SECTIONS,
    candidates: {
      discovery: [...candidates.discovery.map(projectCandidate), ...recommendationCohorts],
      courseDiscovery: candidates.discovery.map(projectCandidate),
      started: candidates.started.map(projectCandidate),
      ...projections
    }
  }
  const promptContext = { roleInstruction: rolePrompt.systemInstruction, promptInput: input }
  const request = {
    systemInstruction: { parts: [{ text: renderGuide(promptContext, 'delimited') }] },
    contents: [{ role: 'user', parts: [{ text: JSON.stringify(input) }] }],
    generationConfig: { responseMimeType: 'text/plain' }
  }
  return {
    request, ...promptContext, role: profileContext.role, availableBlocks, candidateTokensByBlock, tokenMap, details, adaptivePresentations,
    requiredSections: eligibleRequiredSections,
    eligibleRecommendationCohorts: eligibleRecommendations,
    ...(cohortSelection ? { cohortSelection } : {})
  }
}

function normalizeAdaptivePresentation (spec, key, items) {
  const formats = new Set(items.map(item => (item.catalogItem ?? item).deliveryFormat)
    .filter(format => KNOWN_DELIVERY_FORMATS.includes(format)))
  const states = items.map(item => (item.item ?? item).state)
  const compatible = (!(key === 'featured-progress' || key === 'featured-discovery') || items.length >= 2) &&
    (key !== 'resume-hero' || items.length === 1) &&
    (key !== 'scrolling-row' || items.length >= 6) &&
    (key !== 'featured-shelf' || items.length >= 2) &&
    (key !== 'single-recommendation' || items.length === 1) &&
    (key !== 'continue-path-hero' || states.filter(state => state === 'STARTED').length === 1) &&
    (key !== 'path-list' || items.length >= 5) &&
    (key !== 'single-path' || (items.length === 1 && states[0] === 'ENROLLED'))
  const valid = spec.keys.includes(key) && compatible && (key !== 'format-shelves' || formats.size >= 2)
  return valid ? key : spec.keys[0]
}

function resolveGuideSection (section, context) {
  if (!isRecord(section)) throw new GuideFormatError('Guide section must be an object.')
  const adaptiveCohort = section.block === 'suggested-cohorts' && context.cohortSelection
  const adaptiveBlock = context.adaptivePresentations?.[section.block]
  if (!onlyFields(section, ['block', 'rows', ...((adaptiveCohort || adaptiveBlock) ? ['presentation'] : [])])) {
    throw new GuideFormatError('Guide section contains unsupported fields.')
  }
  if (!context.availableBlocks.includes(section.block)) throw new GuideFormatError('Guide section uses an unavailable block.')
  if (!Array.isArray(section.rows)) throw new GuideFormatError('Guide section rows must be an array.')
  if (!section.rows.length) throw new GuideFormatError('Guide section rows must not be empty.')
  const presented = Object.hasOwn(section, 'presentation')
  if ((presented || adaptiveBlock) && !section.rows.every(row => Array.isArray(row) && row.length === 1 &&
    Array.isArray(row[0]) && row[0].length === 1 && isRecord(row[0][0]) &&
    onlyFields(row[0][0], ['type', 'value']) && row[0][0].type === 'token' &&
    typeof row[0][0].value === 'string')) {
    throw new GuideFormatError('An adaptive section row requires exactly one token and no source facts.')
  }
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
  const resolved = { block: section.block, items }
  if (adaptiveCohort || adaptiveBlock) readGuideSection(resolved)
  if (adaptiveBlock && section.block === 'continue-learning' &&
    items.length !== context.candidateTokensByBlock[section.block].length) {
    fail('Continue Learning must retain every started course.')
  }
  let presentation
  let fallbackApplied = false
  if (adaptiveBlock) {
    presentation = { key: normalizeAdaptivePresentation(adaptiveBlock, section.presentation, items) }
    fallbackApplied = presentation.key !== section.presentation
  } else if (adaptiveCohort && presented && section.presentation !== null && section.presentation !== '') {
    try {
      presentation = validateCohortPresentation(section.presentation, items, context)
    } catch (error) {
      if (!(error instanceof GuideFormatError)) throw error
      console.warn('[complete-guide] Unsupported cohort presentation; retaining the selected cohorts.')
      fallbackApplied = true
    }
  } else if (adaptiveCohort) {
    fallbackApplied = true
  }
  return {
    ...resolved,
    ...((adaptiveCohort || adaptiveBlock) ? { fallbackApplied } : {}),
    ...(presentation ? { presentation } : {})
  }
}

function resolveGuideResponse (text, context) {
  return guideSelectionResult(context, () => {
    if (typeof text !== 'string' || text.length > MAX_RESPONSE_LENGTH) fail('Invalid guide response size.')
    const parser = new GuideSectionStream()
    return [...parser.feed(text), parser.finish()].map(section => resolveGuideSection(section, context))
  })
}

function structuredGuideRequest (context) {
  const original = context.request
  const legacySection = {
    type: 'OBJECT',
    properties: {
      block: { type: 'STRING', enum: context.availableBlocks },
      tokens: { type: 'ARRAY', minItems: 1, maxItems: 50, items: { type: 'STRING' } }
    },
    required: ['block', 'tokens'],
    additionalProperties: false
  }
  const presentations = context.cohortSelection?.presentations ?? []
  const adaptiveBranches = Object.entries(context.adaptivePresentations ?? {}).map(([block, spec]) => ({
    type: 'OBJECT',
    properties: {
      block: { type: 'STRING', enum: [block] },
      tokens: { type: 'ARRAY', minItems: 1, maxItems: 50, items: { type: 'STRING', enum: context.candidateTokensByBlock[block] } },
      presentation: { type: 'STRING', enum: spec.keys }
    },
    required: ['block', 'tokens', 'presentation'],
    additionalProperties: false
  }))
  const sectionSchema = presentations.length || adaptiveBranches.length
    ? {
        anyOf: [
          legacySection,
          ...(presentations.length ? [{
            type: 'OBJECT',
            properties: {
              block: { type: 'STRING', enum: ['suggested-cohorts'] },
              tokens: {
                type: 'ARRAY', minItems: 1, maxItems: 4,
                items: { type: 'STRING', enum: context.candidateTokensByBlock['suggested-cohorts'] }
              },
              presentation: { type: 'STRING', enum: presentations }
            },
            required: ['block', 'tokens', 'presentation'],
            additionalProperties: false
          }] : []),
          ...adaptiveBranches
        ]
      } : legacySection
  const responseSchema = {
    type: 'OBJECT',
    properties: {
      sections: {
        type: 'ARRAY', minItems: 1, maxItems: MAX_SECTIONS,
        items: sectionSchema
      }
    },
    required: ['sections'],
    additionalProperties: false
  }
  return {
    ...original,
    systemInstruction: {
      parts: [{ text: renderGuide(context, 'structured', responseSchema) }]
    },
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema
    }
  }
}

function resolveStructuredGuideResponse (text, context) {
  return guideSelectionResult(context, () => readStructuredGuideSections(text, context))
}

function readStructuredGuideSections (text, context) {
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
  return result.sections.map(section => {
    const adaptiveCohort = section?.block === 'suggested-cohorts' && context.cohortSelection
    const adaptiveBlock = context.adaptivePresentations?.[section?.block]
    if (!isRecord(section) || !onlyFields(section, ['block', 'tokens', ...((adaptiveCohort || adaptiveBlock) ? ['presentation'] : [])]) ||
        !Array.isArray(section.tokens) || !section.tokens.length || section.tokens.length > 50 ||
        section.tokens.some(token => typeof token !== 'string')) {
      throw new GuideFormatError('The structured guide section requires a block and candidate tokens.')
    }
    return resolveGuideSection({
      block: section.block,
      rows: section.tokens.map(value => [[{ type: 'token', value }]]),
      ...(Object.hasOwn(section, 'presentation') ? { presentation: section.presentation } : {})
    }, context)
  })
}

async function generateCompleteGuideContent (input, {
  createClient = textGeneration.createTextGenerationClient, loadDetails, cohortPresentationMetadata, cohortInventory, guideContext
} = {}) {
  const context = guideContext ?? buildGuideRequest(input, { loadDetails, cohortPresentationMetadata, cohortInventory })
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
  resolveGuideResponse, structuredGuideRequest, resolveStructuredGuideResponse, generateCompleteGuideContent,
  COHORT_PRESENTATION_CAPABILITY, ADAPTIVE_PRESENTATIONS, KNOWN_DELIVERY_FORMATS, normalizeAdaptivePresentation,
  PREMIUM_HUB_REQUIRED_SECTIONS, validateGuideCapabilities, validateRequiredGuideSections,
  readGuideSection, validateCohortPresentation
}
