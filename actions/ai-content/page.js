/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const { loadRoleContext } = require('../mock-profile/context')
const { buildMockLearnerPage } = require('../mock-learner-page/service')
const { generateAiContent } = require('./service')

/** Separate v5 envelope: the embedded v4 page retains its existing source-bound EDS grammar. */
async function buildAiContentPage ({ learnerId, query, pageContextHistory, dependencies = {} }) {
  const { profileContext, learnerContext } = (dependencies.loadRoleContext ?? loadRoleContext)(learnerId)
  const result = await (dependencies.generateAiContent ?? generateAiContent)({
    profileContext, learnerContext, query, pageContextHistory
  }, dependencies.provider)
  const page = await buildMockLearnerPage({
    learnerId, query, pageContextHistory,
    dependencies: {
      loadContext: async () => ({ statusCode: 200, body: learnerContext }),
      plan: async () => ({ schemaVersion: 1, blocks: result.blocks }),
      blockSources: {
        schemaVersion: 1, demoOnly: true, source: 'ai-content-selection', learnerId,
        recommendations: result.recommendations.map(item => ({ kind: 'course', loId: item.loId }))
      }
    }
  })
  return {
    schemaVersion: 5, mode: 'synthetic-ai-content', demoOnly: true,
    role: profileContext.role, roleStatus: profileContext.roleStatus,
    page, recommendations: result.recommendations, continuation: result.continuation
  }
}

module.exports = { buildAiContentPage }
