/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const { escapeHtmlText, displayFactValue } = require('./escape')
const learning = require('./learning-renderers')
const { PERSONALIZED_HERO } = require('../shared/learning-blocks')
const { COURSE_OUTLINE } = require('../shared/course-outline')
const { SUGGESTED_COHORTS } = require('../shared/default-blocks')
const { COLLECTION_BLOCKS } = require('../shared/learning-collections')

function renderContent (items, hero = false) {
  return items.map(item => {
    if (item.type === 'heading') {
      const text = escapeHtmlText(item.text)
      return hero ? `<h2>${text}</h2>` : `<h3>${text}</h3>`
    }
    if (item.type === 'paragraph') return `<p>${escapeHtmlText(item.text)}</p>`
    if (item.type === 'facts') {
      return item.entries.map(entry =>
        `<p><strong>${escapeHtmlText(entry.label)}:</strong> ${displayFactValue(entry.value)}</p>`).join('')
    }
    throw new TypeError('Unsupported EDS rendering content type.')
  }).join('')
}

/** Renders an already-validated Cards block with one body cell per direct row. */
function renderCardsBlock (blockJson) {
  const rows = blockJson.rows.map(row => `<div><div>${renderContent(row.cells[0].content)}</div></div>`).join('')
  return `<div class="cards">${rows}</div>`
}

/** Renders the validated three-cell summary row; Columns decoration owns layout classes. */
function renderColumnsBlock (blockJson) {
  const cells = blockJson.rows[0].cells.map(cell => `<div>${renderContent(cell.content)}</div>`).join('')
  return `<div class="columns"><div>${cells}</div></div>`
}

/** Hero's text-only H2/facts use one raw content row and cell, with no image or CTA. */
function renderHeroBlock (blockJson) {
  return `<div class="hero"><div><div>${renderContent(blockJson.text, true)}</div></div></div>`
}

const RENDERERS = Object.freeze({
  cards: renderCardsBlock, columns: renderColumnsBlock, hero: renderHeroBlock,
  ...learning.LEARNING_RENDERERS, [PERSONALIZED_HERO]: learning.renderPersonalizedHeroBlock,
  [COURSE_OUTLINE]: learning.renderCourseOutlineBlock,
  [SUGGESTED_COHORTS]: json => learning.renderLearningBlock(SUGGESTED_COHORTS, json),
  ...Object.fromEntries(COLLECTION_BLOCKS.map(block => [block, json => learning.renderLearningBlock(block, json)]))
})

function getBlockRenderers () {
  return { ...RENDERERS }
}

module.exports = { renderCardsBlock, renderColumnsBlock, renderHeroBlock, getBlockRenderers, ...learning }
