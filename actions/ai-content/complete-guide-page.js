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
  structuredGuideRequest, resolveStructuredGuideResponse, readGuideSection,
  COHORT_PRESENTATION_CAPABILITY, validateGuideCapabilities, validateCohortPresentation, normalizeAdaptivePresentation
} = require('./complete-guide')
const { createTextGenerationClient } = require('../shared/text-generation')
const { TextGenerationError } = require('../shared/text-generation-error')
const { GuideSectionStream, GuideFormatError } = require('./section-stream')

const fail = message => { throw new EdsPlanValidationError(message) }
function cohortSnapshot (context) {
  return {
    type: 'cohort-candidates', block: 'suggested-cohorts', version: 1,
    items: structuredClone(context.cohortSelection.eligibleCohorts)
  }
}

function createGuideRenderer (learnerContext, dependencies, context) {
  const details = context?.details ?? (dependencies.loadDetails ?? loadDetailData)()
  const continuation = buildContinueLearningData({ learnerContext })
  const continuedById = new Map((continuation.data?.items ?? []).map(item => [item.loId, item]))
  const hero = buildPersonalizedHeroData({ learnerContext })
  const sectionHtml = (name, json) => `<div>${renderLearningBlock(name, json)}</div>`
  const first = {
    type: 'section', index: 0, block: 'personalized-hero-carousel',
    html: sectionHtml('personalized-hero-carousel', populatePersonalizedHeroBlock(hero.data))
  }
  const seen = new Set()
  const decisions = new Map()
  const selectedCohorts = new Set()
  function render (resolved) {
    const section = { block: resolved.block, ...readGuideSection(resolved) }
    const cohortIds = section.block === 'suggested-cohorts'
      ? section.items.map(source => source.item.id)
      : section.block === 'recommended-learnings'
        ? section.items.filter(source => source.kind === 'cohort').map(source => source.item.id) : []
    if (cohortIds.some(id => selectedCohorts.has(id))) {
      fail('A cohort cannot be selected in both recommendation sections.')
    }
    let cohortPresentation
    if (context?.cohortSelection && section.block === 'suggested-cohorts') {
      const selectedCohortIds = section.items.map(source => source.item.id)
      const candidates = context.cohortSelection.eligibleCohorts
      if (new Set(selectedCohortIds).size !== selectedCohortIds.length ||
        selectedCohortIds.some(id => !candidates.some(item => item.id === id))) {
        fail('The cohort selection does not match the eligible source.')
      }
      if (resolved.presentation !== undefined) {
        const decision = validateCohortPresentation(resolved.presentation.key, section.items, context)
        cohortPresentation = {
          block: 'suggested-cohorts', version: 1, presentation: decision.key, selectedCohortIds
        }
      }
    } else if (resolved.presentation !== undefined && !context?.adaptivePresentations?.[section.block]) {
      fail('Only Suggested Cohorts supports presentation metadata.')
    }
    if (seen.has(section.block)) fail('Guide blocks must not repeat.')
    seen.add(section.block)
    let json
    let presentationItems
    if (section.block === 'suggested-cohorts') {
      const cohorts = buildSuggestedCohortsData(details)
      json = populateSuggestedCohorts({ ...cohorts, items: section.items.map(source => source.item) })
    } else if (['recommended-learnings', 'personalized-learning-paths'].includes(section.block)) {
      const recommendations = section.block === 'recommended-learnings'
        ? section.items.map(source => ({ kind: source.kind ?? 'course', loId: source.loId })) : []
      const collections = buildLearningCollections(
        learnerContext, recommendations, details, context?.eligibleRecommendationCohorts
      )
      const data = collections[section.block]
      if (section.block === 'personalized-learning-paths') data.items = section.items.map(source => source.item)
      presentationItems = data.items
      json = populateCollection(section.block, data)
    } else if (section.block === 'continue-learning') {
      if (section.items.length !== continuedById.size) fail('Continue Learning must retain every started course.')
      const items = section.items.map(source => {
        const item = continuedById.get(source.loId)
        if (!item) fail('A selected started course is unavailable.')
        return item
      })
      if (!items.length) fail('Continue Learning requires a selected started course.')
      presentationItems = items
      json = populateContinueLearningBlock({ ...continuation.data, items })
    } else if (section.block === 'recommended-learning') {
      const selected = buildRecommendedLearningData({
        learnerContext,
        blockSources: {
          schemaVersion: 1, demoOnly: true, source: 'ai-content-selection', learnerId: learnerContext.learner.id,
          recommendations: section.items.map(source => ({ kind: 'course', loId: source.loId }))
        }
      })
      presentationItems = selected.data.items
      json = LEARNING_POPULATORS[section.block](selected.data)
    } else if (LEARNING_POPULATORS[section.block]) {
      const items = section.block === 'learning-path'
        ? section.items[0].item.items : section.items.map(source => source.item)
      if (section.block === 'learning-path') presentationItems = items.filter(item => item.kind !== 'summary')
      json = LEARNING_POPULATORS[section.block]({ heading: HEADINGS[section.block], items })
    } else {
      fail('The selected guide block cannot yet be rendered.')
    }
    cohortIds.forEach(id => selectedCohorts.add(id))
    const adaptivePresentation = context?.adaptivePresentations?.[section.block]
      ? normalizeAdaptivePresentation(
        context.adaptivePresentations[section.block], resolved.presentation?.key, presentationItems
      ) : undefined
    decisions.set(section.block, {
      block: section.block,
      status: 'selected',
      presentation: cohortPresentation?.presentation ?? adaptivePresentation ??
        (section.block === 'suggested-cohorts' ? 'selected-only-carousel' : 'default'),
      selectedCount: section.items.length,
      fallbackApplied: resolved.fallbackApplied ?? false
    })
    return {
      type: 'section', index: seen.size, block: section.block,
      html: sectionHtml(section.block, json),
      ...(cohortPresentation ? { cohortPresentation } : {}),
      ...(context?.adaptivePresentations?.[section.block]
        ? {
            adaptivePresentation: {
              block: section.block,
              version: 1,
              presentation: adaptivePresentation
            }
          } : {})
    }
  }
  function finish () {
    if (!seen.size) fail('The guide page must contain at least one selected block.')
    for (const block of context.requiredSections) {
      if (!seen.has(block)) fail(`The guide response omitted eligible section ${block}.`)
    }
  }
  function summary () {
    return context.availableBlocks.map(block => decisions.get(block) ?? {
      block, status: 'omitted', presentation: null, selectedCount: 0, fallbackApplied: false
    })
  }
  return { first, render, finish, summary }
}

async function buildCompleteGuideEvents ({ learnerId, query, context, roleContext, capabilities, requiredSections }, dependencies = {}) {
  const { profileContext, learnerContext } = roleContext ?? (dependencies.loadRoleContext ?? loadRoleContext)(learnerId)
  const input = {
    profileContext, learnerContext, query, context,
    ...(capabilities === undefined ? {} : { capabilities }),
    ...(requiredSections === undefined ? {} : { requiredSections })
  }
  const adaptive = validateGuideCapabilities(capabilities).includes(COHORT_PRESENTATION_CAPABILITY)
  const guideContext = buildGuideRequest(input, dependencies.provider)
  let renderer = adaptive ? createGuideRenderer(learnerContext, dependencies, guideContext) : undefined
  const events = adaptive ? [cohortSnapshot(guideContext), renderer.first] : []
  try {
    const output = await (dependencies.generateContent ?? generateCompleteGuideContent)(input,
      { ...dependencies.provider, guideContext })
    if (!renderer) {
      renderer = createGuideRenderer(learnerContext, dependencies, guideContext)
      events.push(renderer.first)
    }
    for (const section of output.sections) events.push(renderer.render(section))
    renderer.finish()
    events.push({ type: 'done', title: 'Synthetic My Hub', role: profileContext.role, demoOnly: true, decisions: renderer.summary() })
    return events
  } catch (error) {
    if (adaptive) error.guideEvents = structuredClone(events)
    throw error
  }
}

async function * streamCompleteGuideEvents ({ learnerId, query, context: history, roleContext, signal, capabilities, requiredSections }, dependencies = {}) {
  const { profileContext, learnerContext } = roleContext ?? (dependencies.loadRoleContext ?? loadRoleContext)(learnerId)
  const context = buildGuideRequest({
    profileContext, learnerContext, query, context: history,
    ...(capabilities === undefined ? {} : { capabilities }),
    ...(requiredSections === undefined ? {} : { requiredSections })
  }, dependencies.provider)
  const renderer = createGuideRenderer(learnerContext, dependencies, context)
  if (context.cohortSelection) {
    yield cohortSnapshot(context)
    yield renderer.first
  }
  const createClient = dependencies.provider?.createClient ?? createTextGenerationClient
  const client = createClient()
  if (!client || typeof client.streamContent !== 'function') {
    throw new TextGenerationError('unknown', 503, 'The configured provider does not support streaming.')
  }
  if (!context.cohortSelection) yield renderer.first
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
      yield { type: 'done', title: 'Synthetic My Hub', role: profileContext.role, demoOnly: true, decisions: renderer.summary() }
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
