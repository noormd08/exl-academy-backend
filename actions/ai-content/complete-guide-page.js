/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const { loadRoleContext } = require('../mock-profile/context')
const { setTimeout: delay } = require('node:timers/promises')
const { loadDetailData } = require('../mock-detail-pages/api')
const { buildSuggestedCohortsData, populateSuggestedCohorts } = require('../shared/default-blocks')
const { buildLearningCollections, populateCollection } = require('../shared/learning-collections')
const { buildContinueLearningData, buildPersonalizedHeroData, buildRecommendedLearningData } = require('../eds-block-orchestrator/learning-handlers')
const { LEARNING_POPULATORS, populateContinueLearningBlock, populatePersonalizedHeroBlock } = require('../eds-block-populator/learning-populators')
const { HEADINGS } = require('../shared/learning-blocks')
const { renderLearningBlock } = require('../eds-html-renderer/learning-renderers')
const { EdsPlanValidationError } = require('../eds-block-planner/validation')
const {
  generateCompleteGuideContent, buildGuideRequest, resolveGuideSection, GuideReferenceError,
  structuredGuideRequest, resolveStructuredGuideResponse
} = require('./complete-guide')
const { createTextGenerationClient } = require('../shared/text-generation')
const { TextGenerationError } = require('../shared/text-generation-error')
const { GuideSectionStream, GuideFormatError } = require('./section-stream')

const fail = message => { throw new EdsPlanValidationError(message) }
function readSection (section) {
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

function createGuideRenderer (learnerContext, dependencies) {
  const details = (dependencies.loadDetails ?? loadDetailData)()
  const continuation = buildContinueLearningData({ learnerContext })
  const continuedById = new Map((continuation.data?.items ?? []).map(item => [item.loId, item]))
  const hero = buildPersonalizedHeroData({ learnerContext })
  const sectionHtml = (name, json) => `<div>${renderLearningBlock(name, json)}</div>`
  const first = {
    type: 'section', index: 0, block: 'personalized-hero-carousel',
    html: sectionHtml('personalized-hero-carousel', populatePersonalizedHeroBlock(hero.data))
  }
  const seen = new Set()
  function render (resolved) {
    const section = { block: resolved.block, ...readSection(resolved) }
    if (seen.has(section.block)) fail('Guide blocks must not repeat.')
    seen.add(section.block)
    let json
    if (section.block === 'suggested-cohorts') {
      const cohorts = buildSuggestedCohortsData(details)
      json = populateSuggestedCohorts({ ...cohorts, items: section.items.map(source => source.item) })
    } else if (['recommended-learnings', 'personalized-learning-paths'].includes(section.block)) {
      const recommendations = section.block === 'recommended-learnings'
        ? section.items.map(source => ({ kind: 'course', loId: source.loId })) : []
      const collections = buildLearningCollections(learnerContext, recommendations, details)
      const data = collections[section.block]
      if (section.block === 'personalized-learning-paths') data.items = section.items.map(source => source.item)
      json = populateCollection(section.block, data)
    } else if (section.block === 'continue-learning') {
      if (section.items.length !== continuedById.size) fail('Continue Learning must retain every started course.')
      const items = section.items.map(source => {
        const item = continuedById.get(source.loId)
        if (!item) fail('A selected started course is unavailable.')
        return item
      })
      if (!items.length) fail('Continue Learning requires a selected started course.')
      json = populateContinueLearningBlock({ ...continuation.data, items })
    } else if (section.block === 'recommended-learning') {
      const selected = buildRecommendedLearningData({
        learnerContext,
        blockSources: {
          schemaVersion: 1, demoOnly: true, source: 'ai-content-selection', learnerId: learnerContext.learner.id,
          recommendations: section.items.map(source => ({ kind: 'course', loId: source.loId }))
        }
      })
      json = LEARNING_POPULATORS[section.block](selected.data)
    } else if (LEARNING_POPULATORS[section.block]) {
      const items = section.block === 'learning-path'
        ? section.items[0].item.items : section.items.map(source => source.item)
      json = LEARNING_POPULATORS[section.block]({ heading: HEADINGS[section.block], items })
    } else {
      fail('The selected guide block cannot yet be rendered.')
    }
    return {
      type: 'section', index: seen.size, block: section.block,
      html: sectionHtml(section.block, json)
    }
  }
  function finish () {
    if (!seen.size) fail('The guide page must contain at least one selected block.')
  }
  return { first, render, finish }
}

async function buildCompleteGuideEvents ({ learnerId, query, context, roleContext }, dependencies = {}) {
  const { profileContext, learnerContext } = roleContext ?? (dependencies.loadRoleContext ?? loadRoleContext)(learnerId)
  const output = await (dependencies.generateContent ?? generateCompleteGuideContent)({
    profileContext, learnerContext, query, context
  }, dependencies.provider)
  const renderer = createGuideRenderer(learnerContext, dependencies)
  const events = [renderer.first, ...output.sections.map(renderer.render)]
  renderer.finish()
  events.push({ type: 'done', title: 'Synthetic My Hub', role: profileContext.role, demoOnly: true })
  return events
}

async function * streamCompleteGuideEvents ({ learnerId, query, context: history, roleContext, signal }, dependencies = {}) {
  const { profileContext, learnerContext } = roleContext ?? (dependencies.loadRoleContext ?? loadRoleContext)(learnerId)
  const context = buildGuideRequest({ profileContext, learnerContext, query, context: history })
  const renderer = createGuideRenderer(learnerContext, dependencies)
  const createClient = dependencies.provider?.createClient ?? createTextGenerationClient
  const client = createClient()
  if (!client || typeof client.streamContent !== 'function') {
    throw new TextGenerationError('unknown', 503, 'The configured provider does not support streaming.')
  }
  yield renderer.first
  const structured = client.guideOutputFormat === 'structured'
  const initialRequest = structured ? structuredGuideRequest(context) : context.request
  let request = initialRequest
  for (let attempt = 0; attempt < 3; attempt++) {
    const parser = new GuideSectionStream()
    let receivedText = false
    let emittedSections = 0
    let structuredText = ''
    try {
      for await (const chunk of client.streamContent(request, { signal })) {
        receivedText = true
        if (structured) {
          structuredText += chunk
          if (structuredText.length > 30000) throw new GuideFormatError('The structured guide response exceeds the size limit.')
          continue
        }
        for (const section of parser.feed(chunk)) {
          const event = renderer.render(resolveGuideSection(section, context))
          emittedSections++
          yield event
        }
      }
      const sections = structured
        ? resolveStructuredGuideResponse(structuredText, context).sections
        : [resolveGuideSection(parser.finish(), context)]
      for (const section of sections) {
        const event = renderer.render(section)
        emittedSections++
        yield event
      }
      renderer.finish()
      yield { type: 'done', title: 'Synthetic My Hub', role: profileContext.role, demoOnly: true }
      return
    } catch (error) {
      const invalidReference = error instanceof GuideReferenceError
      const invalidFormat = error instanceof GuideFormatError
      const unavailable = error instanceof TextGenerationError && error.status === 503 && receivedText
      if ((!invalidReference && !invalidFormat && !unavailable) ||
        emittedSections || attempt === 2 || signal?.aborted) throw error
      if (invalidReference || invalidFormat) {
        request = {
          ...initialRequest,
          systemInstruction: {
            parts: [{
              text: `${initialRequest.systemInstruction.parts[0].text}\n${invalidReference
                ? `The previous selection used an invalid reference. For ${error.block}, the only accepted token values are ${JSON.stringify(context.candidateTokensByBlock[error.block] ?? [])}. Copy one of those values exactly; do not use another block's token.`
                : structured
                  ? 'The previous response did not follow the required format. Return one valid JSON object with only a sections array; each section must contain only block and tokens. Copy exact candidate tokens. Do not output Markdown or prose.'
                  : 'The previous response did not follow the required section format. Return complete valid JSON objects with only block and rows, separated by a line containing only ===. Each rows entry must be [[{"type":"token","value":"<exact candidate token>"}]], with exactly one token item and no text. Do not output prose, arrays of sections, or incomplete JSON.'}`
            }]
          }
        }
      }
      const wait = dependencies.wait ?? ((ms, abortSignal) => delay(ms, undefined, { signal: abortSignal }))
      await wait(500 * (2 ** attempt) + Math.floor(Math.random() * 250), signal)
    }
  }
}

module.exports = { buildCompleteGuideEvents, streamCompleteGuideEvents }
