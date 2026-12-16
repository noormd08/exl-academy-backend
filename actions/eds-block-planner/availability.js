/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const registry = require('../eds-block-registry/registry')
const { buildEdsBlockData } = require('../eds-block-orchestrator/service')
const { validateBlockSources } = require('../eds-block-orchestrator/learning-handlers')
const { isRecord } = require('../eds-block-orchestrator/validation')
const { date, LearningBlockError } = require('../shared/learning-blocks')
const { AS_OF, SIMULATION_START } = require('../mock-learner-activity/validation')
const { MAX_BLOCK_INSTANCES } = require('./validation')

const DEFAULT_FOR_YOU_QUERY = 'Recommend relevant learning content and next steps for this learner based on the available learning context.'
const MAX_QUERY_LENGTH = 500
const RESTRICTED_TEXT = /\b(?:course|learningProgram):|\bDEMO_USER_[0-9]+|\b(?:access_token|api[_-]?key|authorization|cp_oauth_jwt)\b|\bbearer\s|https?:\/\/|(?:^|[\s"'(])(?:\/|[A-Za-z]:[\\/])|\.\.?[\\/]/i

function plannerError (code, status, message) {
  const error = new Error(message)
  error.name = 'EdsPlannerError'
  error.code = code
  error.status = status
  return error
}

function requireInput (valid, message) {
  if (!valid) throw plannerError('EDS_PLANNER_INPUT_INVALID', 400, message)
}

function boundedText (value, field, max = 120) {
  requireInput(typeof value === 'string' && value.trim().length > 0 && value.length <= max,
    `${field} must be a non-empty string of at most ${max} characters.`)
  requireInput(!RESTRICTED_TEXT.test(value), `${field} must not contain identifiers, URLs, paths or credential markers.`)
  return value
}

function validateRecommendationQuery (value) {
  if (value === undefined || (typeof value === 'string' && !value.trim())) return DEFAULT_FOR_YOU_QUERY
  if (typeof value !== 'string' || value.trim().length > MAX_QUERY_LENGTH) {
    throw plannerError('EDS_QUERY_INVALID', 400, 'query must be a string of at most 500 characters.')
  }
  const query = value.trim()
  if (RESTRICTED_TEXT.test(query)) {
    throw plannerError('EDS_QUERY_INVALID', 400, 'query must not contain identifiers, URLs, paths or credential markers.')
  }
  return query
}

function boundedList (value, field) {
  requireInput(Array.isArray(value) && value.length <= 20, `${field} must be an array of at most 20 strings.`)
  return [...value].map(item => boundedText(item, field))
}

function extractSignals (context) {
  requireInput(isRecord(context) && isRecord(context.meta) && isRecord(context.learner) && isRecord(context.summary),
    'Supply a normalized Phase 3 learner context with meta, learner and summary.')
  requireInput(context.meta.schemaVersion === 1 && context.meta.demoOnly === true && context.meta.source === 'synthetic-demo',
    'The planner accepts only schemaVersion 1 synthetic-demo learner contexts.')

  const signals = {
    demoOnly: true,
    source: 'synthetic-demo',
    personaId: boundedText(context.learner.personaId, 'personaId', 64),
    jobRole: boundedText(context.learner.jobRole, 'jobRole'),
    interests: boundedList(context.learner.interests, 'interests'),
    activityCounts: {}
  }
  if (context.learner.skills !== undefined) signals.simulatedSkills = boundedList(context.learner.skills, 'simulatedSkills')

  const countFields = ['activityTotal', 'enrolled', 'started', 'completed']
  for (const type of ['courses', 'learningPrograms', 'overall']) {
    const summary = context.summary[type]
    requireInput(isRecord(summary), `summary.${type} is required.`)
    const counts = {}
    for (const field of countFields) {
      requireInput(Number.isSafeInteger(summary[field]) && summary[field] >= 0,
        `summary.${type}.${field} must be a non-negative safe integer.`)
      counts[field] = summary[field]
    }
    requireInput(counts.enrolled + counts.started + counts.completed === counts.activityTotal,
      `summary.${type} state counts must equal activityTotal.`)
    signals.activityCounts[type] = counts
  }
  for (const field of countFields) {
    requireInput(signals.activityCounts.courses[field] + signals.activityCounts.learningPrograms[field] === signals.activityCounts.overall[field],
      `summary.overall.${field} must equal the course and program counts.`)
  }
  return signals
}

function latestActivityDate (context) {
  if (context.learning === undefined) return null
  let latest = null
  for (const event of context.learning.history) {
    try {
      date(event.occurredAt)
    } catch (error) {
      if (!(error instanceof LearningBlockError)) throw error
      throw plannerError('EDS_PLANNER_INPUT_INVALID', 400, 'Activity recency requires valid supplied timestamps.')
    }
    requireInput(event.occurredAt.length === 24 && event.occurredAt >= SIMULATION_START && event.occurredAt <= AS_OF,
      'Activity recency requires canonical timestamps within the fixed synthetic window.')
    if (latest === null || event.occurredAt > latest) latest = event.occurredAt
  }
  return latest === null ? null : latest.slice(0, 10)
}

/** Resolves actual semantic readiness without I/O, renderer duplication or provider-created selections. */
function resolveBlockAvailability (input) {
  const context = isRecord(input) ? input.learnerContext : undefined
  const learnerSignals = extractSignals(context)
  const eligible = registry.getPlannerEligibleBlocks()
  try {
    registry.validateBlockRegistry(eligible)
    if (eligible.some(block => block.plannerEligible !== true)) throw new Error('Invalid eligible registry')
  } catch {
    throw plannerError('EDS_PLANNER_REGISTRY_INVALID', 500, 'No valid registry-eligible block inventory is available.')
  }
  const sources = validateBlockSources(input.blockSources, context)
  // Preview/test selections do not establish a feature or recommendation provider; only the deterministic
  // history-interest ranking is a trusted recommendation provider.
  const provider = sources?.source === 'history-interest-ranking' && sources.recommendations !== undefined
  const blockSources = sources?.learningProgramId === undefined && !provider ? undefined : {
    schemaVersion: sources.schemaVersion, demoOnly: sources.demoOnly, source: sources.source,
    learnerId: sources.learnerId,
    ...(sources.learningProgramId === undefined ? {} : { learningProgramId: sources.learningProgramId }),
    ...(provider ? { recommendations: sources.recommendations } : {})
  }
  const sections = []
  for (let index = 0; index < eligible.length; index += MAX_BLOCK_INSTANCES) {
    const blockPlan = { schemaVersion: 1, blocks: eligible.slice(index, index + MAX_BLOCK_INSTANCES).map(block => block.name) }
    sections.push(...buildEdsBlockData({
      learnerContext: context, blockPlan, ...(blockSources === undefined ? {} : { blockSources })
    }).sections)
  }
  const availability = sections.map(section => {
    if (section.block === 'explore-categories' && section.status === 'ready' &&
      section.data.items.some(item => item.courseCount === 0)) {
      return { block: section.block, status: 'blocked', reason: 'category_taxonomy_unavailable' }
    }
    return { block: section.block, status: section.status, ...(section.reason === undefined ? {} : { reason: section.reason }) }
  })
  const availableBlocks = availability.filter(item => item.status === 'ready').map(item => item.block)
  const skills = sections.find(section => section.block === 'skills-development')
  const skillItems = skills?.status === 'ready' ? skills.data.items : []
  learnerSignals.learningGoalThemes = boundedList([...new Set(skillItems
    .filter(item => item.evidence.includes('GOAL')).map(item => item.skill))], 'learningGoalThemes')
  learnerSignals.skillEvidence = {
    declared: skillItems.some(item => item.evidence.includes('PROFILE_DECLARATION')),
    assessmentBacked: skillItems.some(item => item.score !== null)
  }
  learnerSignals.latestActivityDate = latestActivityDate(context)
  return { availableBlocks, availability, learnerSignals }
}

function resolveMyHubAvailability (input) {
  const result = resolveBlockAvailability(input)
  return {
    ...result,
    availableBlocks: result.availableBlocks.filter(name => !['hero', 'recommended-learning'].includes(name)),
    availability: result.availability.filter(item => !['hero', 'recommended-learning'].includes(item.block))
  }
}

module.exports = {
  resolveBlockAvailability, resolveMyHubAvailability, plannerError,
  DEFAULT_FOR_YOU_QUERY, MAX_QUERY_LENGTH, validateRecommendationQuery
}
