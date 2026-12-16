/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const registry = require('./registry')
const { validateBlockPlan, EdsPlanValidationError, MAX_BLOCK_INSTANCES } = require('../eds-block-planner/validation')
const { LEARNING_BLOCKS } = require('../shared/learning-blocks')
const { COURSE_OUTLINE } = require('../shared/course-outline')
const { DEFAULT_BLOCKS, MAX_PAGE_SECTIONS } = require('../shared/default-blocks')

function requirePlan (condition, message) {
  if (!condition) throw new EdsPlanValidationError(message)
}

/** Internal renderability policy only; never used to validate Gemini output or exposed as HTTP input. */
function validateRenderingPlan (plan) {
  requirePlan(plan !== null && typeof plan === 'object' && !Array.isArray(plan) &&
    Reflect.ownKeys(plan).length === 2 && ['schemaVersion', 'blocks'].every(key =>
      Object.hasOwn(plan, key) && Object.hasOwn(Object.getOwnPropertyDescriptor(plan, key), 'value')),
  'A rendering plan requires only schemaVersion and blocks.')
  requirePlan(plan.schemaVersion === 1 && Array.isArray(plan.blocks) &&
    Reflect.ownKeys(plan.blocks).length === plan.blocks.length + 1 &&
    [...plan.blocks].every((name, index) => Object.hasOwn(plan.blocks, index) && typeof name === 'string'),
  'A rendering plan requires schemaVersion 1 and a dense name array.')
  if (!plan.blocks.some(name => LEARNING_BLOCKS.includes(name) || DEFAULT_BLOCKS.includes(name) || name === COURSE_OUTLINE)) return validateBlockPlan(JSON.stringify(plan))
  const maximum = plan.blocks[0] === DEFAULT_BLOCKS[0] && DEFAULT_BLOCKS.every(name => plan.blocks.includes(name))
    ? MAX_PAGE_SECTIONS : MAX_BLOCK_INSTANCES
  requirePlan(plan.blocks.length > 0 && plan.blocks.length <= maximum,
    `Rendering plans require 1 to ${maximum} instances.`)
  const renderable = new Map(registry.getRenderableBlocks().map(block => [block.name, block]))
  const seen = new Set()
  for (const name of plan.blocks) {
    const block = renderable.get(name)
    requirePlan(block, 'Rendering plans require exact registered backend-renderable names.')
    requirePlan(!seen.has(name) || block.repeatable, 'A rendering plan repeats a non-repeatable block.')
    seen.add(name)
  }
  return { schemaVersion: 1, blocks: [...plan.blocks] }
}

module.exports = { validateRenderingPlan }
