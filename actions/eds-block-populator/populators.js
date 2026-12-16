/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const learning = require('./learning-populators')
const { PERSONALIZED_HERO } = require('../shared/learning-blocks')
const { COURSE_OUTLINE } = require('../shared/course-outline')
const { populateCourseOutlineBlock } = require('./course-outline')
const { SUGGESTED_COHORTS, populateSuggestedCohorts } = require('../shared/default-blocks')
const { COLLECTION_BLOCKS, populateCollection } = require('../shared/learning-collections')
const SUMMARY_GROUPS = Object.freeze([
  Object.freeze({ field: 'courses', heading: 'Course activity' }),
  Object.freeze({ field: 'learningPrograms', heading: 'Learning-program activity' }),
  Object.freeze({ field: 'overall', heading: 'Overall activity' })
])
const SUMMARY_LABELS = Object.freeze({
  catalogTotal: 'Catalog total',
  activityTotal: 'Activity total',
  enrolled: 'ENROLLED',
  started: 'STARTED',
  completed: 'COMPLETED'
})
const CARD_LABELS = Object.freeze({
  loId: 'Learning object ID',
  type: 'Type',
  state: 'State',
  progressPercent: 'Progress (%)'
})

/** One text-only body cell per Cards row; facts are ordinary rich-text display data. */
function populateCardsBlock (data) {
  return {
    rows: data.items.map(item => {
      const content = [{ type: 'heading', level: 3, text: item.title }]
      if (Object.hasOwn(item, 'description')) content.push({ type: 'paragraph', text: item.description })
      content.push({
        type: 'facts',
        entries: Object.entries(CARD_LABELS).map(([field, label]) => ({ label, value: item[field] }))
      })
      return { cells: [{ content }] }
    })
  }
}

/** The Columns decorator supports a first row with three cells, not just its two-column default. */
function populateColumnsBlock (data) {
  return {
    rows: [{
      cells: SUMMARY_GROUPS.map(({ field, heading }) => ({
        content: [
          { type: 'heading', level: 3, text: heading },
          {
            type: 'facts',
            entries: Object.entries(SUMMARY_LABELS).map(([key, label]) => ({ label, value: data[field][key] }))
          }
        ]
      }))
    }]
  }
}

/** Hero has no row parser or required image; use an H2 rather than its image-oriented white H1. */
function populateHeroBlock (data) {
  const entries = [
    { label: 'Persona', value: data.personaId },
    { label: 'Interests', value: [...data.interests] }
  ]
  if (Object.hasOwn(data, 'simulatedSkills')) entries.push({ label: 'Simulated skills', value: [...data.simulatedSkills] })
  return {
    text: [
      { type: 'heading', level: 2, text: data.jobRole },
      { type: 'facts', entries }
    ]
  }
}

const POPULATORS = Object.freeze({
  cards: populateCardsBlock,
  columns: populateColumnsBlock,
  hero: populateHeroBlock,
  ...learning.LEARNING_POPULATORS,
  [PERSONALIZED_HERO]: learning.populatePersonalizedHeroBlock,
  [COURSE_OUTLINE]: populateCourseOutlineBlock,
  [SUGGESTED_COHORTS]: populateSuggestedCohorts,
  ...Object.fromEntries(COLLECTION_BLOCKS.map(block => [block, data => populateCollection(block, data)]))
})

function getBlockPopulators () {
  return { ...POPULATORS }
}

module.exports = {
  populateCardsBlock, populateColumnsBlock, populateHeroBlock, getBlockPopulators,
  SUMMARY_GROUPS, SUMMARY_LABELS, CARD_LABELS, ...learning, populateCourseOutlineBlock
}
