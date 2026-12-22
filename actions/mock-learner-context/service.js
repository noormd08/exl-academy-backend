/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const assert = require('node:assert/strict')
const { validateFixtures, validateCatalogReferences } = require('./validation')
const { buildRichLearnerActivity } = require('../mock-learner-activity/service')
const { DATE_FIELDS } = require('../mock-learner-activity/validation')

function summarizeActivity (enrollments, catalogTotal) {
  return {
    catalogTotal,
    activityTotal: enrollments.length,
    enrolled: enrollments.filter(item => item.state === 'ENROLLED').length,
    started: enrollments.filter(item => item.state === 'STARTED').length,
    completed: enrollments.filter(item => item.state === 'COMPLETED').length
  }
}

/**
 * Builds a detached synthetic context from already-loaded JSON objects, without I/O.
 * @param {object} input
 * @param {string} input.learnerId Demo learner ID from the profile fixture.
 * @param {object} input.learners Complete { schemaVersion, demoOnly, source, learners } fixture.
 * @param {object} input.learnerActivity Complete { schemaVersion, demoOnly, source, enrollments } fixture.
 * @param {object} input.catalog Complete { courses, learningPrograms } catalog.
 * @param {object} [input.learnerActivitySupplement] Optional validated-v2 synthetic evidence.
 * @returns {object} { meta, learner, activity, summary, catalog }. Activity records retain
 * source fields and add type and catalogItem. enrolledIds/startedIds/completedIds mean the
 * exact ENROLLED/STARTED/COMPLETED states. Each summary has catalogTotal, activityTotal,
 * enrolled, started and completed counts. Profile skills remain explicitly synthetic.
 * @throws {import('node:assert').AssertionError} Invalid input, fixtures, learner or catalog references.
 */
function buildMockLearnerContext (input) {
  assert.ok(input !== null && typeof input === 'object' && !Array.isArray(input),
    'Input must be an object containing learnerId, learners, learnerActivity and catalog')
  const { learnerId, learners, learnerActivity, catalog } = input
  assert.ok(typeof learnerId === 'string' && /^DEMO_USER_(?:[0-9]{3}|01[1-4]_1)$/.test(learnerId),
    'Missing or invalid learnerId; provide a DEMO_USER_<three digits> identifier')
  validateFixtures(learners, learnerActivity)
  const learner = learners.learners.find(item => item.id === learnerId)
  assert.ok(learner, `Unknown demo learner ID: ${learnerId}; select an ID from learners.learners`)

  const rich = input.learnerActivitySupplement === undefined ? undefined : buildRichLearnerActivity({
    learnerId, learners, learnerActivity, catalog, supplement: input.learnerActivitySupplement
  })
  const resolvedActivity = rich ? rich.learnerActivity : learnerActivity
  const byId = validateCatalogReferences(catalog, resolvedActivity)
  const enrollments = resolvedActivity.enrollments
    .filter(item => item.learnerId === learnerId)
    .map(item => {
      const match = byId.get(item.loId)
      const evidence = rich?.timelines.get(item.loId)
      const dates = evidence ? Object.fromEntries(DATE_FIELDS.filter(field => Object.hasOwn(evidence, field))
        .map(field => [field, evidence[field]])) : {}
      return { ...item, ...dates, type: match.type, catalogItem: match.item }
    })
  const courses = enrollments.filter(item => item.type === 'course')
  const learningPrograms = enrollments.filter(item => item.type === 'learningProgram')
  const idsFor = state => enrollments.filter(item => item.state === state).map(item => item.loId)

  const context = {
    meta: { schemaVersion: learners.schemaVersion, demoOnly: learners.demoOnly, source: learners.source },
    learner,
    activity: {
      enrollments,
      enrolledIds: idsFor('ENROLLED'),
      startedIds: idsFor('STARTED'),
      completedIds: idsFor('COMPLETED')
    },
    summary: {
      courses: summarizeActivity(courses, catalog.courses.length),
      learningPrograms: summarizeActivity(learningPrograms, catalog.learningPrograms.length),
      overall: summarizeActivity(enrollments, catalog.courses.length + catalog.learningPrograms.length)
    },
    catalog
  }
  if (rich) context.learning = rich.learning
  return structuredClone(context)
}

module.exports = { buildMockLearnerContext }
