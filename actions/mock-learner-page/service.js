/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const { getMockLearnerContext } = require('../mock-learner-context/api')
const { planEdsBlocks } = require('../eds-block-planner/service')
const { buildEdsBlockData } = require('../eds-block-orchestrator/service')
const { populateEdsBlockJson } = require('../eds-block-populator/service')
const { renderEdsSections } = require('../eds-html-renderer/service')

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
 * @param {{learnerId: string, dependencies?: object}} input Server-side dependency injection only.
 * @returns {Promise<object>} The complete, unchanged Phase 9 rendering result.
 */
async function buildMockLearnerPage ({ learnerId, dependencies = {} } = {}) {
  const {
    loadContext = getMockLearnerContext,
    plan = planEdsBlocks,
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
  const contextInput = { learnerContext, ...(blockSources === undefined ? {} : { blockSources }) }
  const blockPlan = await plan(contextInput)
  const blockData = buildData({ ...contextInput, blockPlan })
  const populatedBlocks = populate({ blockData })
  return render({ populatedBlocks })
}

module.exports = { buildMockLearnerPage, MockLearnerPageError }
