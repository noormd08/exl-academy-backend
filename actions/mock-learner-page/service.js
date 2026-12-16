/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const { getMockLearnerContext } = require('../mock-learner-context/api')
const { planMyHubBlocks } = require('../eds-block-planner/service')
const { resolveMyHubAvailability, DEFAULT_FOR_YOU_QUERY, validateRecommendationQuery } = require('../eds-block-planner/availability')
const { validateMyHubLayoutPlan } = require('../eds-block-planner/validation')
const { DEFAULT_BLOCKS, buildSuggestedCohortsData } = require('../shared/default-blocks')
const { loadDetailData } = require('../mock-detail-pages/api')
const { loadCohortProgress } = require('./cohort-progress')
const { buildEdsBlockData } = require('../eds-block-orchestrator/service')
const { populateEdsBlockJson } = require('../eds-block-populator/service')
const { renderEdsSections } = require('../eds-html-renderer/service')
const { validateRenderedEdsSections } = require('../eds-html-renderer/validation')
const { validatePageComposition } = require('./validation')
const { buildHistoryRecommendations, buildProfileRecommendations } = require('./history-interest')
const { buildLearningCollections } = require('../shared/learning-collections')
const { validatePageContextHistory } = require('./page-context')

class MockLearnerPageError extends Error {
  constructor (statusCode, message) {
    super(message)
    this.name = 'MockLearnerPageError'
    this.statusCode = statusCode
  }
}

/**
 * Composes a synthetic page by passing existing stage contracts directly, without internal HTTP.
 * The existing context adapter owns file loading, Phase 3 construction and safe data errors.
 * @param {{learnerId: string, query?: string, dependencies?: object}} input Server-side dependency injection only.
 * @returns {Promise<object>} Version-4 Hero-first page with a validated personalized layout plan.
 */
async function buildMockLearnerPage ({ learnerId, query = DEFAULT_FOR_YOU_QUERY, pageContextHistory, dependencies = {} } = {}) {
  const validatedQuery = validateRecommendationQuery(query)
  const history = pageContextHistory === undefined ? undefined : validatePageContextHistory(pageContextHistory)
  const {
    loadContext = getMockLearnerContext,
    plan = planMyHubBlocks,
    buildData = buildEdsBlockData,
    populate = populateEdsBlockJson,
    render = renderEdsSections,
    blockSources
  } = dependencies
  const contextResult = await loadContext(learnerId)
  if (contextResult.statusCode !== 200) {
    throw new MockLearnerPageError(contextResult.statusCode, contextResult.body.error)
  }
  const learnerContext = contextResult.body
  // Trusted history-derived recommendations; an explicit server-side blockSources override always wins.
  const details = loadDetailData()
  const selections = blockSources ?? buildHistoryRecommendations({ history, learnerContext }) ??
    buildProfileRecommendations({ learnerContext })
  const heroCohort = loadCohortProgress(details).get(learnerId)
  const sources = {
    ...selections,
    learningCollections: buildLearningCollections(learnerContext, selections.recommendations ?? [], details),
    suggestedCohorts: buildSuggestedCohortsData(details),
    ...(heroCohort === undefined ? {} : { heroCohort })
  }
  const contextInput = { learnerContext, blockSources: sources }
  const { availableBlocks } = resolveMyHubAvailability(contextInput)
  const selectedPlan = validateMyHubLayoutPlan(await plan({
    ...contextInput, query: validatedQuery, ...(history === undefined ? {} : { pageContextHistory: history })
  }), availableBlocks)
  const defaultPlan = { schemaVersion: 1, blocks: [...DEFAULT_BLOCKS] }
  const optionalPlan = { schemaVersion: 1, blocks: selectedPlan.blocks.filter(name => !DEFAULT_BLOCKS.includes(name)) }
  const layoutPlan = { schemaVersion: 1, blocks: [DEFAULT_BLOCKS[0], ...selectedPlan.blocks] }
  const blockData = buildData({ ...contextInput, blockPlan: layoutPlan })
  const populatedBlocks = populate({ blockData })
  const rendered = render({ populatedBlocks })
  validateRenderedEdsSections(rendered, populatedBlocks)
  return validatePageComposition({ ...rendered, schemaVersion: 4, defaultPlan, optionalPlan, layoutPlan }, availableBlocks)
}

module.exports = { buildMockLearnerPage, MockLearnerPageError }
