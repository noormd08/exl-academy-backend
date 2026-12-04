/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const registry = require('../eds-block-registry/registry')
const { validateRenderingPlan } = require('../eds-block-registry/rendering-plan')
const { validateBlockSources } = require('./learning-handlers')
const { LearningBlockError } = require('../shared/learning-blocks')
const handlers = require('./handlers')
const {
  validateLearnerContext, validateHandlerResult, EdsBlockDataError, requireData, isRecord
} = require('./validation')

/**
 * Executes semantic handlers for a context and validated internal rendering plan.
 * @param {{learnerContext: object, blockPlan: {schemaVersion: number, blocks: string[]}}} input
 * @param {{getHandlers?: Function}} [dependencies] Test-only handler-map factory.
 * @returns {{schemaVersion: number, demoOnly: boolean, source: string, sections: object[]}}
 * One { block, status, data, reason? } per occurrence; no Gemini, I/O, EDS JSON or HTML.
 */
function buildEdsBlockData (input, { getHandlers = handlers.getBlockDataHandlers } = {}) {
  requireData(isRecord(input), 'EDS_CONTEXT_INVALID', 'Supply learnerContext and blockPlan.')
  validateLearnerContext(input.learnerContext)
  const { blockPlan } = input
  requireData(isRecord(blockPlan) && Object.keys(blockPlan).sort().join(',') === 'blocks,schemaVersion' &&
    typeof blockPlan.schemaVersion === 'number' && Array.isArray(blockPlan.blocks) &&
    [...blockPlan.blocks].every(name => typeof name === 'string'),
  'EDS_BLOCK_PLAN_INVALID', 'blockPlan must contain only numeric schemaVersion and a string blocks array.')
  const plan = validateRenderingPlan({ schemaVersion: blockPlan.schemaVersion, blocks: [...blockPlan.blocks] })
  validateBlockSources(input.blockSources, input.learnerContext)

  const eligible = registry.getRenderableBlocks()
  try {
    registry.validateBlockRegistry(eligible)
  } catch {
    throw new EdsBlockDataError('EDS_HANDLERS_INVALID', 'The renderable block registry is invalid.')
  }
  let mapping
  try {
    mapping = getHandlers()
  } catch {
    throw new EdsBlockDataError('EDS_HANDLERS_INVALID', 'Unable to resolve backend block data handlers.')
  }
  requireData(isRecord(mapping), 'EDS_HANDLERS_INVALID', 'The handler mapping must be an object.')
  const eligibleNames = new Set(eligible.map(block => block.name))
  for (const [name, handler] of Object.entries(mapping)) {
    requireData(eligibleNames.has(name) && typeof handler === 'function',
      'EDS_HANDLERS_INVALID', 'Handler mappings must contain only exact registry-renderable block names and functions.')
  }
  for (const block of eligible) {
    requireData(Object.hasOwn(mapping, block.name) && typeof mapping[block.name] === 'function',
      'EDS_HANDLER_MISSING', `Missing semantic data handler for ${block.name}.`)
  }

  let context
  try {
    context = structuredClone(input.learnerContext)
  } catch {
    throw new EdsBlockDataError('EDS_CONTEXT_INVALID', 'learnerContext must be a cloneable Phase 3 data snapshot.')
  }
  const sections = plan.blocks.map(block => {
    let result
    try {
      result = mapping[block]({
        learnerContext: structuredClone(context),
        ...(input.blockSources === undefined ? {} : { blockSources: structuredClone(input.blockSources) })
      })
    } catch (error) {
      if (error instanceof EdsBlockDataError) throw error
      if (error instanceof LearningBlockError) throw new EdsBlockDataError('EDS_HANDLER_FAILED', error.message)
      throw new EdsBlockDataError('EDS_HANDLER_FAILED', `The ${block} semantic data handler failed.`)
    }
    validateHandlerResult(block, result, context, input.blockSources)
    return { block, ...structuredClone(result) }
  })
  return {
    schemaVersion: 1,
    demoOnly: context.meta.demoOnly,
    source: context.meta.source,
    sections
  }
}

module.exports = { buildEdsBlockData }
