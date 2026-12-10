/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const { buildMockLearnerPage, MockLearnerPageError } = require('./service')
const { GeminiError } = require('../shared/gemini')
const { EdsPlanValidationError } = require('../eds-block-planner/validation')
const { EdsBlockDataError } = require('../eds-block-orchestrator/validation')
const { EdsBlockJsonError } = require('../eds-block-populator/validation')
const { EdsHtmlRenderError } = require('../eds-html-renderer/validation')

function failure (statusCode, code, message) {
  if (statusCode >= 500) console.error(`[mock-learner-page] ${code}`)
  return { statusCode, body: { error: message } }
}

/** Local-only HTTP adapter for the explicitly versioned mandatory-Hero page. */
async function getMockLearnerPage (learnerId, { query, pageContextHistory, dependencies, buildPage = buildMockLearnerPage } = {}) {
  try {
    return { statusCode: 200, body: await buildPage({ learnerId, query, pageContextHistory, dependencies }) }
  } catch (error) {
    if (error?.code === 'EDS_QUERY_INVALID') {
      return failure(400, 'query:invalid', 'Invalid query. Use at most 500 characters without identifiers, URLs, paths or credential markers.')
    }
    if (error?.code === 'PAGE_CONTEXT_INVALID') return failure(400, 'history:invalid', 'Invalid page context history.')
    if (error instanceof MockLearnerPageError) {
      return failure(error.statusCode, 'context:unavailable', error.message)
    }
    if (error instanceof GeminiError || error?.code === 'EDS_PLANNER_CLIENT_UNAVAILABLE' ||
      error?.code === 'EDS_PLANNER_REQUEST_FAILED') {
      const status = [429, 503].includes(error.status) ? error.status : 502
      return failure(status, 'planner:unavailable', status === 429
        ? 'The page planner is rate limited. Try again shortly.'
        : 'Gemini page planning is unavailable. Check backend Gemini configuration and try again.')
    }
    if (error instanceof EdsPlanValidationError) {
      return failure(502, 'planner:invalid-output', 'Gemini returned an invalid EDS block plan.')
    }
    if (error instanceof EdsBlockDataError) {
      return failure(500, 'data:failed', 'Unable to prepare data for the synthetic learner page.')
    }
    if (error instanceof EdsBlockJsonError) {
      return failure(500, 'population:failed', 'Unable to populate the synthetic learner page.')
    }
    if (error instanceof EdsHtmlRenderError) {
      return failure(500, 'rendering:failed', 'Unable to render the synthetic learner page.')
    }
    return failure(500, 'page:failed', 'Unable to generate the synthetic learner page.')
  }
}

module.exports = { getMockLearnerPage }
