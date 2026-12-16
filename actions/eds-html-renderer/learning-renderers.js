/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const { escapeHtmlText, displayFactValue } = require('./escape')
const { PERSONALIZED_HERO } = require('../shared/learning-blocks')
const { COURSE_OUTLINE } = require('../shared/course-outline')
const { readCourseOutlineJson } = require('../eds-block-populator/course-outline-validation')

function renderLearningContent (items) {
  return items.map(item => {
    if (item.type === 'heading') return `<h${item.level}>${escapeHtmlText(item.text)}</h${item.level}>`
    if (item.type === 'paragraph') return `<p>${escapeHtmlText(item.text)}</p>`
    if (item.type === 'value') return item.value === null ? '' : escapeHtmlText(item.value)
    if (item.type === 'facts') {
      return item.entries.map(entry =>
        `<p><strong>${escapeHtmlText(entry.label)}:</strong>${entry.value === null ? '' : ` ${displayFactValue(entry.value)}`}</p>`).join('')
    }
    if (item.type === 'list') {
      return item.entries.length
        ? `<ul>${item.entries.map(entry => `<li>${escapeHtmlText(entry.text)}</li>`).join('')}</ul>` : ''
    }
    if (item.type === 'id-list') {
      return `<ul>${item.entries.map(entry => `<li>${escapeHtmlText(entry.id)}</li>`).join('')}</ul>`
    }
    if (item.type === 'image') {
      return `<picture><img src="${escapeHtmlText(item.src)}" alt="${escapeHtmlText(item.alt)}"></picture>`
    }
    if (item.type === 'link') return `<p><a href="${escapeHtmlText(item.href)}">${escapeHtmlText(item.text)}</a></p>`
    throw new TypeError('Unsupported structured learning content.')
  }).join('')
}

function renderLearningBlock (name, json) {
  const rows = json.rows.map(row => `<div>${row.cells.map(cell =>
    `<div>${renderLearningContent(cell.content)}</div>`).join('')}</div>`).join('')
  return `<div class="${name}">${rows}</div>`
}

function renderLearningSpotlightBlock (json) { return renderLearningBlock('learning-spotlight', json) }
function renderLearningStatsBlock (json) { return renderLearningBlock('learning-stats', json) }
function renderContinueLearningBlock (json) { return renderLearningBlock('continue-learning', json) }
function renderRecommendedLearningBlock (json) { return renderLearningBlock('recommended-learning', json) }
function renderLearningPathBlock (json) { return renderLearningBlock('learning-path', json) }
function renderSkillsDevelopmentBlock (json) { return renderLearningBlock('skills-development', json) }
function renderExploreCategoriesBlock (json) { return renderLearningBlock('explore-categories', json) }
function renderAchievementsBlock (json) { return renderLearningBlock('achievements', json) }
function renderPersonalizedHeroBlock (json) { return renderLearningBlock(PERSONALIZED_HERO, json) }
function renderCourseOutlineBlock (json) {
  readCourseOutlineJson(json)
  return renderLearningBlock(COURSE_OUTLINE, json)
}

const LEARNING_RENDERERS = Object.freeze({
  'learning-spotlight': renderLearningSpotlightBlock,
  'learning-stats': renderLearningStatsBlock,
  'continue-learning': renderContinueLearningBlock,
  'recommended-learning': renderRecommendedLearningBlock,
  'learning-path': renderLearningPathBlock,
  'skills-development': renderSkillsDevelopmentBlock,
  'explore-categories': renderExploreCategoriesBlock,
  achievements: renderAchievementsBlock
})

module.exports = {
  renderLearningSpotlightBlock, renderLearningStatsBlock, renderContinueLearningBlock,
  renderRecommendedLearningBlock, renderLearningPathBlock, renderSkillsDevelopmentBlock,
  renderExploreCategoriesBlock, renderAchievementsBlock, renderPersonalizedHeroBlock, renderCourseOutlineBlock, renderLearningBlock, LEARNING_RENDERERS
}
