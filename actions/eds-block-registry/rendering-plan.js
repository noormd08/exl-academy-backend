/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const registry = require('./registry')
const { validateBlockPlan, EdsPlanValidationError, MAX_BLOCK_INSTANCES } = require('../eds-block-planner/validation')
const { LEARNING_BLOCKS, PERSONALIZED_HERO } = require('../shared/learning-blocks')
const { COURSE_OUTLINE } = require('../shared/course-outline')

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
  if (!plan.blocks.some(name => LEARNING_BLOCKS.includes(name) || name === PERSONALIZED_HERO || name === COURSE_OUTLINE)) return validateBlockPlan(JSON.stringify(plan))
  requirePlan(plan.blocks.length > 0 && plan.blocks.length <= MAX_BLOCK_INSTANCES,
    `Rendering plans require 1 to ${MAX_BLOCK_INSTANCES} instances.`)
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
