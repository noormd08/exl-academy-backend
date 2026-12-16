/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const { LEARNING_FIELDS, FACT_LABELS, PERSONALIZED_HERO, HERO_COHORT_LABELS, titleField, thirdCell, factFields } = require('../shared/learning-blocks')

function populateLearningBlock (block, data) {
  const hero = block === PERSONALIZED_HERO
  const intro = [{ type: 'heading', level: hero ? 1 : 2, text: data.heading }]
  if (Object.hasOwn(data, 'description')) intro.push({ type: 'paragraph', text: data.description })
  const introCells = [{ content: intro }]
  if (hero) introCells.push({ content: [{ type: 'facts', entries: [
    { label: FACT_LABELS.schemaVersion, value: data.schemaVersion },
    { label: FACT_LABELS.status, value: data.status },
    ...(data.cohort ? Object.entries(HERO_COHORT_LABELS).map(([field, label]) => ({
      label, value: structuredClone(data.cohort[field])
    })) : [])
  ] }] })
  const rows = [{ cells: introCells }]
  for (const item of data.items) {
    if (block === 'learning-stats') {
      rows.push({
        cells: LEARNING_FIELDS[block].map(field => ({
          content: Object.hasOwn(item, field) ? [{ type: 'value', value: item[field] }] : []
        }))
      })
      continue
    }
    const body = [{ type: 'heading', level: 3, text: item[titleField(block)] }]
    if (Object.hasOwn(item, 'description')) body.push({ type: 'paragraph', text: item.description })
    const facts = {
      type: 'facts',
      entries: factFields(block).filter(field => Object.hasOwn(item, field))
        .map(field => ({ label: FACT_LABELS[field], value: structuredClone(item[field]) }))
    }
    const third = thirdCell(block)
    const optional = []
    if (Object.hasOwn(item, third)) {
      if (third === 'image') optional.push({ type: 'image', ...item.image })
      else optional.push({
        type: 'list',
        entries: item[third].map(({ kind, loId, title }) => ({ kind, loId, text: title }))
      })
    }
    const actions = ['action', 'secondaryAction'].filter(field => Object.hasOwn(item, field))
      .map(field => ({ type: 'link', href: item[field].href, text: item[field].label }))
    rows.push({ cells: [{ content: body }, { content: [facts] }, { content: optional }, { content: actions }] })
  }
  return { rows }
}

function populateLearningSpotlightBlock (data) { return populateLearningBlock('learning-spotlight', data) }
function populateLearningStatsBlock (data) { return populateLearningBlock('learning-stats', data) }
function populateContinueLearningBlock (data) { return populateLearningBlock('continue-learning', data) }
function populateRecommendedLearningBlock (data) { return populateLearningBlock('recommended-learning', data) }
function populateLearningPathBlock (data) { return populateLearningBlock('learning-path', data) }
function populateSkillsDevelopmentBlock (data) { return populateLearningBlock('skills-development', data) }
function populateExploreCategoriesBlock (data) { return populateLearningBlock('explore-categories', data) }
function populateAchievementsBlock (data) { return populateLearningBlock('achievements', data) }
function populatePersonalizedHeroBlock (data) { return populateLearningBlock(PERSONALIZED_HERO, data) }

const LEARNING_POPULATORS = Object.freeze({
  'learning-spotlight': populateLearningSpotlightBlock,
  'learning-stats': populateLearningStatsBlock,
  'continue-learning': populateContinueLearningBlock,
  'recommended-learning': populateRecommendedLearningBlock,
  'learning-path': populateLearningPathBlock,
  'skills-development': populateSkillsDevelopmentBlock,
  'explore-categories': populateExploreCategoriesBlock,
  achievements: populateAchievementsBlock
})

module.exports = {
  populateLearningSpotlightBlock, populateLearningStatsBlock, populateContinueLearningBlock,
  populateRecommendedLearningBlock, populateLearningPathBlock, populateSkillsDevelopmentBlock,
  populateExploreCategoriesBlock, populateAchievementsBlock, populatePersonalizedHeroBlock, LEARNING_POPULATORS
}
