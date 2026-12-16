/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const registry = require('../eds-block-registry/registry')
const { DEFAULT_BLOCKS } = require('../shared/default-blocks')

const MAX_BLOCK_INSTANCES = 6
const MAX_MY_HUB_OPTIONAL_BLOCKS = MAX_BLOCK_INSTANCES - 1
const MAX_PLAN_TEXT_LENGTH = 4096

class EdsPlanValidationError extends Error {
  constructor (message) {
    super(`Invalid EDS block plan: ${message}`)
    this.name = 'EdsPlanValidationError'
    this.code = 'EDS_PLAN_INVALID'
    this.status = 502
  }
}

function requirePlan (valid, message) {
  if (!valid) throw new EdsPlanValidationError(message)
}

function parsePlan (text) {
  requirePlan(typeof text === 'string' && text.trim().length > 0, 'Expected non-empty JSON text.')
  requirePlan(text.length <= MAX_PLAN_TEXT_LENGTH, `Response exceeds ${MAX_PLAN_TEXT_LENGTH} characters.`)
  let plan
  try {
    plan = JSON.parse(text)
  } catch {
    throw new EdsPlanValidationError('Response must be valid JSON.')
  }
  return plan
}

function validatePlan (plan, availableBlocks, myHub, layout = false) {
  requirePlan(plan !== null && typeof plan === 'object' && !Array.isArray(plan), 'Response must be a JSON object.')
  requirePlan(Reflect.ownKeys(plan).length === 2 && ['schemaVersion', 'blocks'].every(key =>
    Object.hasOwn(plan, key) && Object.hasOwn(Object.getOwnPropertyDescriptor(plan, key), 'value')),
  'Only schemaVersion and blocks are required and allowed.')
  requirePlan(plan.schemaVersion === 1, 'schemaVersion must be exactly 1.')
  requirePlan(Array.isArray(plan.blocks), 'blocks must be an array.')
  const required = layout ? DEFAULT_BLOCKS.slice(1) : []
  const maximum = (myHub ? MAX_MY_HUB_OPTIONAL_BLOCKS : MAX_BLOCK_INSTANCES) + required.length
  const minimum = layout ? required.length : myHub && (availableBlocks === undefined ||
    (Array.isArray(availableBlocks) && availableBlocks.length === 0)) ? 0 : 1
  requirePlan(plan.blocks.length >= minimum && plan.blocks.length <= maximum,
    `blocks must contain ${minimum} to ${maximum} instances.`)
  requirePlan(Reflect.ownKeys(plan.blocks).length === plan.blocks.length + 1 &&
    [...plan.blocks].every((name, index) => Object.hasOwn(plan.blocks, index)),
  'blocks must be a dense array without extra properties.')

  const eligibleNames = new Set(registry.getPlannerEligibleBlocks()
    .filter(block => !myHub || !['hero', 'recommended-learning'].includes(block.name)).map(block => block.name))
  let availableNames
  if (availableBlocks !== undefined) {
    requirePlan(Array.isArray(availableBlocks) && (myHub || availableBlocks.length > 0) &&
      new Set(availableBlocks).size === availableBlocks.length &&
      [...availableBlocks].every(name => typeof name === 'string' && eligibleNames.has(name)),
    'Current availability must contain unique exact planner-eligible names.')
    availableNames = new Set([...availableBlocks, ...required])
  }
  const seen = new Set()
  for (const [index, name] of plan.blocks.entries()) {
    requirePlan(typeof name === 'string' && name.trim().length > 0, `Block at index ${index} must be a non-empty string.`)
    const block = registry.getBlockByName(name)
    requirePlan(block !== undefined, `Block at index ${index} is not an exact registered name.`)
    requirePlan(required.includes(name) || (block.plannerEligible === true && eligibleNames.has(name)),
      `Block at index ${index} is not planner-eligible.`)
    requirePlan(availableNames === undefined || availableNames.has(name), `Block at index ${index} is not currently available for this learner.`)
    requirePlan(!seen.has(name) || block.repeatable === true, `Block at index ${index} is not repeatable.`)
    seen.add(name)
  }
  requirePlan(required.every(name => seen.has(name)), 'Every mandatory default block must appear exactly once.')
  return { schemaVersion: 1, blocks: [...plan.blocks] }
}

/** Legacy provider contract remains one to six names. */
function validateBlockPlan (text, availableBlocks) {
  return validatePlan(parsePlan(text), availableBlocks, false)
}

/** Route-owned optional plans accept provider text or an already-parsed server-side plan. */
function validateMyHubPlan (value, availableBlocks) {
  return validatePlan(typeof value === 'string' ? parsePlan(value) : value, availableBlocks, true)
}

/** AI orders every non-Hero default together with up to five available optional instances. */
function validateMyHubLayoutPlan (value, availableBlocks) {
  return validatePlan(typeof value === 'string' ? parsePlan(value) : value, availableBlocks, true, true)
}

module.exports = {
  validateBlockPlan, validateMyHubPlan, validateMyHubLayoutPlan,
  EdsPlanValidationError, MAX_BLOCK_INSTANCES, MAX_MY_HUB_OPTIONAL_BLOCKS
}
