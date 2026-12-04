/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const registry = require('../eds-block-registry/registry')

const MAX_BLOCK_INSTANCES = 6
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

/** Validates static approval and, for provider output, the backend's current ready-name allowlist. */
function validateBlockPlan (text, availableBlocks) {
  requirePlan(typeof text === 'string' && text.trim().length > 0, 'Expected non-empty JSON text.')
  requirePlan(text.length <= MAX_PLAN_TEXT_LENGTH, `Response exceeds ${MAX_PLAN_TEXT_LENGTH} characters.`)
  let plan
  try {
    plan = JSON.parse(text)
  } catch {
    throw new EdsPlanValidationError('Response must be valid JSON.')
  }
  requirePlan(plan !== null && typeof plan === 'object' && !Array.isArray(plan), 'Response must be a JSON object.')
  requirePlan(Object.keys(plan).sort().join(',') === 'blocks,schemaVersion', 'Only schemaVersion and blocks are required and allowed.')
  requirePlan(plan.schemaVersion === 1, 'schemaVersion must be exactly 1.')
  requirePlan(Array.isArray(plan.blocks), 'blocks must be an array.')
  requirePlan(plan.blocks.length > 0 && plan.blocks.length <= MAX_BLOCK_INSTANCES,
    `blocks must contain 1 to ${MAX_BLOCK_INSTANCES} instances.`)

  const eligibleNames = new Set(registry.getPlannerEligibleBlocks().map(block => block.name))
  let availableNames
  if (availableBlocks !== undefined) {
    requirePlan(Array.isArray(availableBlocks) && availableBlocks.length > 0 &&
      new Set(availableBlocks).size === availableBlocks.length &&
      [...availableBlocks].every(name => typeof name === 'string' && eligibleNames.has(name)),
    'Current availability must contain unique exact planner-eligible names.')
    availableNames = new Set(availableBlocks)
  }
  const seen = new Set()
  for (const [index, name] of plan.blocks.entries()) {
    requirePlan(typeof name === 'string' && name.trim().length > 0, `Block at index ${index} must be a non-empty string.`)
    const block = registry.getBlockByName(name)
    requirePlan(block !== undefined, `Block at index ${index} is not an exact registered name.`)
    requirePlan(block.plannerEligible === true && eligibleNames.has(name), `Block at index ${index} is not planner-eligible.`)
    requirePlan(availableNames === undefined || availableNames.has(name), `Block at index ${index} is not currently available for this learner.`)
    requirePlan(!seen.has(name) || block.repeatable === true, `Block at index ${index} is not repeatable.`)
    seen.add(name)
  }
  return { schemaVersion: 1, blocks: [...plan.blocks] }
}

module.exports = { validateBlockPlan, EdsPlanValidationError, MAX_BLOCK_INSTANCES }
