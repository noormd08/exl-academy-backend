/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const assert = require('node:assert/strict')
const { validateFixtures, validateCatalogReferences } = require('../mock-learner-context/validation')

const SUMMARY_FIELDS = Object.freeze(['catalogTotal', 'activityTotal', 'enrolled', 'started', 'completed'])
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value)

class EdsBlockDataError extends Error {
  constructor (code, message) {
    super(message)
    this.name = 'EdsBlockDataError'
    this.code = code
  }
}

function requireData (valid, code, message) {
  if (!valid) throw new EdsBlockDataError(code, message)
}

function requireEqual (actual, expected, code, message) {
  try {
    // Compare detached data values rather than realm-specific object/array prototypes.
    assert.deepEqual(structuredClone(actual), structuredClone(expected))
  } catch (error) {
    if (!(error instanceof assert.AssertionError) && error?.name !== 'DataCloneError') throw error
    throw new EdsBlockDataError(code, message)
  }
}

/** Validates the supplied Phase 3 snapshot, without building another context or doing I/O. */
function validateLearnerContext (context) {
  const code = 'EDS_CONTEXT_INVALID'
  requireData(isRecord(context) && ['meta', 'learner', 'activity', 'summary', 'catalog'].every(key => isRecord(context[key])),
    code, 'learnerContext must contain Phase 3 meta, learner, activity, summary and catalog objects.')
  const metadata = {
    schemaVersion: context.meta.schemaVersion,
    demoOnly: context.meta.demoOnly,
    source: context.meta.source
  }
  const activityData = { ...metadata, enrollments: context.activity.enrollments }
  try {
    validateFixtures({ ...metadata, learners: [context.learner] }, activityData)
  } catch (error) {
    if (!(error instanceof assert.AssertionError)) throw error
    throw new EdsBlockDataError(code, 'Invalid synthetic metadata, learner profile or activity. Check IDs, duplicates, states and progress.')
  }
  for (const field of ['interests', 'skills']) {
    const values = context.learner[field]
    requireData((field === 'skills' && values === undefined) || (Array.isArray(values) &&
      [...values].every(value => typeof value === 'string' && value.trim().length > 0)),
    code, `learner.${field} must contain only non-empty text values.`)
  }
  let catalogById
  try {
    catalogById = validateCatalogReferences(context.catalog, activityData)
  } catch (error) {
    if (!(error instanceof assert.AssertionError)) throw error
    throw new EdsBlockDataError(code, 'Invalid catalog or activity references. Check IDs, prefixes, types, required fields and duplicates.')
  }

  for (const enrollment of context.activity.enrollments) {
    const match = catalogById.get(enrollment.loId)
    requireData(enrollment.type === match.type, code, 'Activity type must match its catalog collection.')
    requireEqual(enrollment.catalogItem, match.item, code, 'Joined activity catalogItem must exactly match the supplied catalog entry.')
  }
  for (const [field, state] of [['enrolledIds', 'ENROLLED'], ['startedIds', 'STARTED'], ['completedIds', 'COMPLETED']]) {
    const expected = context.activity.enrollments.filter(item => item.state === state).map(item => item.loId)
    requireEqual(context.activity[field], expected, code, `activity.${field} must match the exact ${state} records in source order.`)
  }
  for (const [type, catalogTotal] of [
    ['courses', context.catalog.courses.length],
    ['learningPrograms', context.catalog.learningPrograms.length],
    ['overall', context.catalog.courses.length + context.catalog.learningPrograms.length]
  ]) {
    const items = context.activity.enrollments.filter(item => type === 'overall' ||
      item.type === (type === 'courses' ? 'course' : 'learningProgram'))
    const expected = {
      catalogTotal,
      activityTotal: items.length,
      enrolled: items.filter(item => item.state === 'ENROLLED').length,
      started: items.filter(item => item.state === 'STARTED').length,
      completed: items.filter(item => item.state === 'COMPLETED').length
    }
    requireData(isRecord(context.summary[type]), code, `summary.${type} is required.`)
    for (const field of SUMMARY_FIELDS) {
      const count = context.summary[type][field]
      requireData(Number.isSafeInteger(count) && count >= 0 && count === expected[field],
        code, `summary.${type}.${field} must be a non-negative integer matching the catalog and activity.`)
    }
  }
}

/** Validates semantic output against the already-validated source, not an EDS row/cell schema. */
function validateHandlerResult (block, result, context, blockSources) {
  const code = 'EDS_HANDLER_RESULT_INVALID'
  requireData(isRecord(result) && ['ready', 'empty', 'blocked'].includes(result.status), code, 'Handler status must be ready, empty or blocked.')
  const fields = result.status === 'ready' ? ['data', 'status'] : ['data', 'reason', 'status']
  requireEqual(Object.keys(result).sort(), fields, code, 'Handler result has missing or unsupported fields.')
  requireData(result.data !== undefined, code, 'Handler data is required.')
  if (require('../shared/learning-collections').COLLECTION_BLOCKS.includes(block)) {
    requireEqual(result, blockSources?.learningCollections
      ? { status: 'ready', data: blockSources.learningCollections[block] }
      : { status: 'blocked', reason: 'learning_collection_unavailable', data: null },
    code, 'Default learning collections must preserve the trusted selected-learner projection.')
    return
  }
  if (block === require('../shared/default-blocks').SUGGESTED_COHORTS) {
    requireEqual(result, blockSources?.suggestedCohorts
      ? { status: 'ready', data: blockSources.suggestedCohorts }
      : { status: 'blocked', reason: 'cohort_catalog_unavailable', data: null },
    code, 'Cohort suggestions must preserve the supplied trusted catalog projection.')
    return
  }
  if (block === require('../shared/course-outline').COURSE_OUTLINE) {
    const { LearningBlockError } = require('../shared/learning-blocks')
    try {
      require('./course-outline').validateCourseOutlineResult(result, context, blockSources)
    } catch (error) {
      if (!(error instanceof LearningBlockError)) throw error
      throw new EdsBlockDataError(code, error.message)
    }
    return
  }
  if (result.status !== 'ready') {
    requireData(typeof result.reason === 'string' && /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/.test(result.reason),
      code, 'Empty or blocked results require a machine-readable reason.')
  }
  const { PERSONALIZED_HERO, LearningBlockError } = require('../shared/learning-blocks')
  if (block === PERSONALIZED_HERO) {
    try {
      require('./learning-handlers').validatePersonalizedHeroResult(result, context, blockSources)
    } catch (error) {
      if (!(error instanceof LearningBlockError)) throw error
      throw new EdsBlockDataError(code, error.message)
    }
    return
  }
  if (result.status === 'blocked') {
    requireData(result.data === null, code, 'Blocked handler data must be null.')
    return
  }
  const { LEARNING_BLOCKS } = require('../shared/learning-blocks')
  if (LEARNING_BLOCKS.includes(block)) {
    try {
      require('./learning-handlers').validateLearningHandlerResult(block, result, context, blockSources)
    } catch (error) {
      if (!(error instanceof LearningBlockError)) throw error
      throw new EdsBlockDataError(code, error.message)
    }
    return
  }
  if (result.status === 'empty') {
    requireData(block === 'cards' && result.reason === 'no_learner_activity' && context.activity.enrollments.length === 0,
      code, 'Only Cards with no learner activity has an empty result in the current handler contract.')
    requireEqual(result.data, { items: [] }, code, 'Empty Cards must contain an empty items array.')
    return
  }

  requireData(isRecord(result.data), code, 'Ready handler data must be an object.')
  if (block === 'cards') {
    requireEqual(Object.keys(result.data), ['items'], code, 'Cards data may contain only items.')
    requireData(Array.isArray(result.data.items) && result.data.items.length > 0 &&
      result.data.items.length === context.activity.enrollments.length,
    code, 'Ready Cards must contain one item per learner activity record.')
    for (const [index, enrollment] of context.activity.enrollments.entries()) {
      const expected = {
        loId: enrollment.loId,
        title: enrollment.catalogItem.title,
        type: enrollment.type,
        state: enrollment.state,
        progressPercent: enrollment.progressPercent
      }
      if (enrollment.catalogItem.description !== undefined) expected.description = enrollment.catalogItem.description
      requireEqual(result.data.items[index], expected, code, 'Cards items must preserve the joined source fields without invented metadata.')
    }
    return
  }
  if (block === 'columns') {
    const expected = Object.fromEntries(['courses', 'learningPrograms', 'overall'].map(type =>
      [type, Object.fromEntries(SUMMARY_FIELDS.map(field => [field, context.summary[type][field]]))]))
    requireEqual(result.data, expected, code, 'Columns data must preserve the validated course, program and overall summary counts.')
    return
  }
  if (block === 'hero') {
    const expected = {
      personaId: context.learner.personaId,
      jobRole: context.learner.jobRole,
      interests: context.learner.interests
    }
    if (context.learner.skills !== undefined) expected.simulatedSkills = context.learner.skills
    requireEqual(result.data, expected, code, 'Hero data must contain only the available synthetic profile fields.')
    return
  }
  throw new EdsBlockDataError(code, 'No ready semantic result contract exists for this block.')
}

module.exports = {
  validateLearnerContext, validateHandlerResult, EdsBlockDataError, requireData, isRecord, SUMMARY_FIELDS
}
