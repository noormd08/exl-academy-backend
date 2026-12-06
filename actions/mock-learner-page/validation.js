/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const { validateMyHubPlan, MAX_BLOCK_INSTANCES } = require('../eds-block-planner/validation')
const { PERSONALIZED_HERO } = require('../shared/learning-blocks')
const { EdsHtmlRenderError } = require('../eds-html-renderer/validation')

function requirePage (condition, message) {
  if (!condition) throw new EdsHtmlRenderError(message, 'EDS_PAGE_COMPOSITION_INVALID')
}

function fields (value, names) {
  requirePage(value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Reflect.ownKeys(value).length === names.length && names.every(name => Object.hasOwn(value, name) &&
      Object.hasOwn(Object.getOwnPropertyDescriptor(value, name), 'value')),
  'The combined page has missing, unknown or non-data fields.')
}

function array (value) {
  requirePage(Array.isArray(value) && Reflect.ownKeys(value).length === value.length + 1 &&
    [...value].every((item, index) => Object.hasOwn(value, index)), 'Page lists must be dense arrays.')
}

/** Composition validation complements the existing source-bound JSON/HTML validators. */
function validatePageComposition (page, availableBlocks) {
  fields(page, ['schemaVersion', 'demoOnly', 'source', 'optionalPlan', 'sections', 'omittedSections'])
  requirePage(page.schemaVersion === 2 && page.demoOnly === true && page.source === 'synthetic-demo',
    'The combined page requires explicit version-2 synthetic metadata.')
  const optional = validateMyHubPlan(page.optionalPlan, availableBlocks)
  const names = [PERSONALIZED_HERO, ...optional.blocks]
  array(page.sections)
  array(page.omittedSections)
  requirePage(names.length <= MAX_BLOCK_INSTANCES &&
    page.sections.length + page.omittedSections.length === names.length,
  'A mandatory Hero and optional occurrences must fit the six-section budget.')
  const seen = new Set()
  for (const [items, omitted] of [[page.sections, false], [page.omittedSections, true]]) {
    let previous = -1
    for (const item of items) {
      fields(item, omitted ? ['planIndex', 'block', 'status', 'reason'] : ['planIndex', 'block', 'html'])
      requirePage(Number.isSafeInteger(item.planIndex) && item.planIndex > previous &&
        item.planIndex < names.length && !seen.has(item.planIndex) && item.block === names[item.planIndex],
      'Final indexes and names must preserve the mandatory-first complete plan.')
      previous = item.planIndex
      seen.add(item.planIndex)
      if (omitted) {
        requirePage(item.planIndex !== 0 && ['empty', 'blocked'].includes(item.status) &&
          typeof item.reason === 'string' && /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/.test(item.reason),
        'The mandatory Hero cannot be omitted; optional omissions require explicit reasons.')
      } else {
        requirePage(typeof item.html === 'string' && item.html.length > 0 && item.html.length <= 1000000,
          'Rendered sections require bounded validated HTML.')
      }
    }
  }
  requirePage(seen.size === names.length && page.sections[0]?.planIndex === 0 &&
    page.sections[0].block === PERSONALIZED_HERO, 'Exactly one mandatory Hero must render first.')
  return page
}

module.exports = { validatePageComposition }
