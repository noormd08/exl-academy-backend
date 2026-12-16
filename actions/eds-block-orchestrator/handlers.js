/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const { isRecord, SUMMARY_FIELDS } = require('./validation')
const learning = require('./learning-handlers')
const { PERSONALIZED_HERO } = require('../shared/learning-blocks')
const { COURSE_OUTLINE } = require('../shared/course-outline')
const outline = require('./course-outline')
const { SUGGESTED_COHORTS, validateSuggestedCohortsData } = require('../shared/default-blocks')
const { COLLECTION_BLOCKS, validateCollectionData } = require('../shared/learning-collections')

function buildSuggestedCohorts ({ blockSources }) {
  if (!blockSources?.suggestedCohorts) return { status: 'blocked', reason: 'cohort_catalog_unavailable', data: null }
  return { status: 'ready', data: structuredClone(validateSuggestedCohortsData(blockSources.suggestedCohorts)) }
}

const hasText = value => typeof value === 'string' && value.trim().length > 0
const textList = value => Array.isArray(value) && [...value].every(hasText)

/** Semantic activity cards; no catalog-only enrollment, recommendation rule, URLs or markup. */
function buildCardsData ({ learnerContext } = {}) {
  const enrollments = learnerContext?.activity?.enrollments
  if (!Array.isArray(enrollments)) {
    return { status: 'blocked', reason: 'learner_activity_unavailable', data: null }
  }
  if (!enrollments.length) {
    return { status: 'empty', reason: 'no_learner_activity', data: { items: [] } }
  }
  if (!enrollments.every(item => isRecord(item) && isRecord(item.catalogItem) &&
    item.catalogItem.id === item.loId && hasText(item.catalogItem.title))) {
    return { status: 'blocked', reason: 'activity_catalog_join_unavailable', data: null }
  }
  const items = enrollments.map(item => {
    const card = {
      loId: item.loId,
      title: item.catalogItem.title,
      type: item.type,
      state: item.state,
      progressPercent: item.progressPercent
    }
    if (item.catalogItem.description !== undefined) card.description = item.catalogItem.description
    return card
  })
  return { status: 'ready', data: { items } }
}

/** Semantic summaries; three named domains do not prescribe EDS columns or cells. */
function buildColumnsData ({ learnerContext } = {}) {
  const summary = learnerContext?.summary
  if (!isRecord(summary) || !['courses', 'learningPrograms', 'overall'].every(type =>
    isRecord(summary[type]) && SUMMARY_FIELDS.every(field =>
      Number.isSafeInteger(summary[type][field]) && summary[type][field] >= 0))) {
    return { status: 'blocked', reason: 'learning_summary_unavailable', data: null }
  }
  const data = Object.fromEntries(['courses', 'learningPrograms', 'overall'].map(type =>
    [type, Object.fromEntries(SUMMARY_FIELDS.map(field => [field, summary[type][field]]))]))
  return { status: 'ready', data }
}

/** The Hero source has no required image; expose profile data without inventing copy or assets. */
function buildHeroData ({ learnerContext } = {}) {
  const learner = learnerContext?.learner
  if (!isRecord(learner) || !hasText(learner.personaId) || !hasText(learner.jobRole) ||
    !textList(learner.interests) || (learner.skills !== undefined && !textList(learner.skills))) {
    return { status: 'blocked', reason: 'learner_profile_unavailable', data: null }
  }
  const data = {
    personaId: learner.personaId,
    jobRole: learner.jobRole,
    interests: [...learner.interests]
  }
  if (learner.skills !== undefined) data.simulatedSkills = [...learner.skills]
  return { status: 'ready', data }
}

// This is handler coverage, not eligibility policy; the orchestrator checks the live Phase 5 registry.
const HANDLERS = Object.freeze({
  cards: buildCardsData, columns: buildColumnsData, hero: buildHeroData,
  ...learning.LEARNING_HANDLERS, [PERSONALIZED_HERO]: learning.buildPersonalizedHeroData,
  [COURSE_OUTLINE]: outline.buildCourseOutlineData,
  [SUGGESTED_COHORTS]: buildSuggestedCohorts,
  ...Object.fromEntries(COLLECTION_BLOCKS.map(name => [name, ({ blockSources }) => (
    blockSources?.learningCollections
      ? { status: 'ready', data: structuredClone(validateCollectionData(name, blockSources.learningCollections[name])) }
      : { status: 'blocked', reason: 'learning_collection_unavailable', data: null }
  )]))
})

function getBlockDataHandlers () {
  return { ...HANDLERS }
}

module.exports = { buildCardsData, buildColumnsData, buildHeroData, getBlockDataHandlers, ...learning, ...outline }
