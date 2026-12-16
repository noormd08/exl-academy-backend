/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const { buildMockLearnerPage, MockLearnerPageError } = require('./service')
const { TextGenerationError } = require('../shared/text-generation-error')
const { getTextGenerationConfig } = require('../shared/text-generation')
const { EdsPlanValidationError } = require('../eds-block-planner/validation')
const { EdsBlockDataError } = require('../eds-block-orchestrator/validation')
const { EdsBlockJsonError } = require('../eds-block-populator/validation')
const { EdsHtmlRenderError } = require('../eds-html-renderer/validation')
const { buildAiContentPage } = require('../ai-content/page')

function failure (statusCode, code, message) {
  if (statusCode >= 500) console.error(`[mock-learner-page] ${code}`)
  return { statusCode, body: { error: message } }
}

/** Local-only HTTP adapter for the explicitly versioned default-first page. */
async function getMockLearnerPage (learnerId, { query, pageContextHistory, dependencies, mode, buildPage = buildMockLearnerPage } = {}) {
  try {
    if (mode !== undefined && mode !== 'synthetic-ai-content') return failure(400, 'mode:invalid', 'Invalid page mode.')
    const generate = mode === 'synthetic-ai-content' ? buildAiContentPage : buildPage
    return { statusCode: 200, body: await generate({ learnerId, query, pageContextHistory, dependencies }) }
  } catch (error) {
    if (error?.code === 'ROLE_LEARNER_UNKNOWN') return failure(404, 'learner:unknown', 'Unknown synthetic role learner.')
    if (error?.code === 'EDS_QUERY_INVALID') {
      return failure(400, 'query:invalid', 'Invalid query. Use at most 500 characters without identifiers, URLs, paths or credential markers.')
    }
    if (error?.code === 'PAGE_CONTEXT_INVALID') return failure(400, 'history:invalid', 'Invalid page context history.')
    if (error instanceof MockLearnerPageError) {
      return failure(error.statusCode, 'context:unavailable', error.message)
    }
    if (error instanceof TextGenerationError || error?.code === 'EDS_PLANNER_CLIENT_UNAVAILABLE' ||
      error?.code === 'EDS_PLANNER_REQUEST_FAILED') {
      const status = [429, 503].includes(error.status) ? error.status : 502
      const label = error.provider === 'copilot' ? 'Copilot' : 'Gemini'
      return failure(status, 'planner:unavailable', status === 429
        ? 'The page planner is rate limited. Try again shortly.'
        : `${label} page planning is unavailable. Check backend ${label} configuration and try again.`)
    }
    if (error instanceof EdsPlanValidationError) {
      const label = getTextGenerationConfig().provider === 'copilot' ? 'Copilot' : 'Gemini'
      return failure(502, 'planner:invalid-output', `${label} returned an invalid EDS block plan.`)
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
