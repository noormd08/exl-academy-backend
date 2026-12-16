/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const { validateMyHubLayoutPlan } = require('../eds-block-planner/validation')
const { PERSONALIZED_HERO } = require('../shared/learning-blocks')
const { DEFAULT_BLOCKS, MAX_PAGE_SECTIONS } = require('../shared/default-blocks')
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
  fields(page, ['schemaVersion', 'demoOnly', 'source', 'defaultPlan', 'optionalPlan', 'layoutPlan', 'sections', 'omittedSections'])
  requirePage(page.schemaVersion === 4 && page.demoOnly === true && page.source === 'synthetic-demo',
    'The combined page requires explicit version-4 synthetic metadata.')
  fields(page.defaultPlan, ['schemaVersion', 'blocks'])
  array(page.defaultPlan.blocks)
  requirePage(page.defaultPlan.schemaVersion === 1 && page.defaultPlan.blocks.length === DEFAULT_BLOCKS.length &&
    DEFAULT_BLOCKS.every((name, index) => page.defaultPlan.blocks[index] === name),
  'Default blocks must preserve the backend-owned inventory.')
  fields(page.layoutPlan, ['schemaVersion', 'blocks'])
  array(page.layoutPlan.blocks)
  requirePage(page.layoutPlan.schemaVersion === 1 && page.layoutPlan.blocks[0] === PERSONALIZED_HERO,
    'The personalized layout must keep the mandatory Hero first.')
  const selected = validateMyHubLayoutPlan({ schemaVersion: 1, blocks: page.layoutPlan.blocks.slice(1) }, availableBlocks)
  fields(page.optionalPlan, ['schemaVersion', 'blocks'])
  array(page.optionalPlan.blocks)
  const optional = selected.blocks.filter(name => !DEFAULT_BLOCKS.includes(name))
  requirePage(page.optionalPlan.schemaVersion === 1 && optional.length === page.optionalPlan.blocks.length &&
    optional.every((name, index) => page.optionalPlan.blocks[index] === name),
  'Optional inventory must preserve its occurrences in the personalized layout.')
  const names = page.layoutPlan.blocks
  array(page.sections)
  array(page.omittedSections)
  requirePage(names.length <= MAX_PAGE_SECTIONS &&
    page.sections.length + page.omittedSections.length === names.length,
  'Four defaults and up to five optional occurrences must fit the nine-section budget.')
  const seen = new Set()
  for (const [items, omitted] of [[page.sections, false], [page.omittedSections, true]]) {
    let previous = -1
    for (const item of items) {
      fields(item, omitted ? ['planIndex', 'block', 'status', 'reason'] : ['planIndex', 'block', 'html'])
      requirePage(Number.isSafeInteger(item.planIndex) && item.planIndex > previous &&
        item.planIndex < names.length && !seen.has(item.planIndex) && item.block === names[item.planIndex],
      'Final indexes and names must preserve the personalized layout plan.')
      previous = item.planIndex
      seen.add(item.planIndex)
      if (omitted) {
        requirePage(!DEFAULT_BLOCKS.includes(item.block) && ['empty', 'blocked'].includes(item.status) &&
          typeof item.reason === 'string' && /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/.test(item.reason),
        'Default blocks cannot be omitted; optional omissions require explicit reasons.')
      } else {
        requirePage(typeof item.html === 'string' && item.html.length > 0 && item.html.length <= 1000000,
          'Rendered sections require bounded validated HTML.')
      }
    }
  }
  requirePage(seen.size === names.length && page.sections[0]?.planIndex === 0 &&
    page.sections[0].block === PERSONALIZED_HERO, 'Exactly one mandatory Hero must render first.')
  requirePage(DEFAULT_BLOCKS.every(name => page.sections.filter(item => item.block === name).length === 1),
    'Every default section must render exactly once in the personalized layout.')
  return page
}

module.exports = { validatePageComposition }
