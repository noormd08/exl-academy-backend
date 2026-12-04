/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const { AssertionError } = require('node:assert')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const { buildMockLearnerContext } = require('./service')
const { validateExpandedCatalog } = require('../mock-catalog/validation')

function failure (statusCode, code, message) {
  if (statusCode >= 500) console.error(`[mock-learner-context] ${code}`)
  return { statusCode, body: { error: message } }
}

/**
 * Loads the four local datasets and returns the pure service output or a safe HTTP error.
 * @param {string} learnerId ID selected from the request path, never used as a file path.
 * @param {object} [dependencies] Test-only synchronous file reader injection.
 * @returns {{statusCode: number, body: object}} No context wrapper on successful responses.
 */
function getMockLearnerContext (learnerId, { readFile = readFileSync } = {}) {
  const data = {}
  for (const [name, file, label] of [
    ['learners', 'mocks/learners.mock.json', 'Synthetic learner profiles'],
    ['learnerActivity', 'mocks/learner-activity.mock.json', 'Synthetic learner activity'],
    ['catalog', 'mocks/for-you-catalog.v2.mock.json', 'Local learning catalog'],
    ['learnerActivitySupplement', 'mocks/learner-activity.v2.mock.json', 'Supplemental synthetic learner activity']
  ]) {
    let source
    try {
      source = readFile(path.join(__dirname, '../..', file), 'utf8')
    } catch {
      return failure(503, `${name}:unavailable`, `${label} could not be loaded.`)
    }
    try {
      data[name] = JSON.parse(source)
    } catch {
      return failure(500, `${name}:invalid-json`, `${label} must contain valid JSON.`)
    }
  }

  try {
    validateExpandedCatalog(data.catalog)
    data.catalog = { courses: data.catalog.courses, learningPrograms: data.catalog.learningPrograms }
    return { statusCode: 200, body: buildMockLearnerContext({ learnerId, ...data }) }
  } catch (error) {
    // Phase 3 uses assertions rather than typed selection errors; do not expose their details.
    if (error instanceof AssertionError) {
      if (error.message.startsWith('Unknown demo learner ID:')) {
        return failure(404, 'learner:unknown', 'Unknown demo learner ID.')
      }
      if (error.message.startsWith('Missing or invalid learnerId;')) {
        return failure(400, 'learner:invalid', 'Invalid demo learner ID.')
      }
      return failure(500, 'data:invalid',
        'Local mock learner data is invalid. Check the synthetic profiles, activity and catalog references.')
    }
    return failure(500, 'context:failed', 'Unable to build the mock learner context.')
  }
}

module.exports = { getMockLearnerContext }
