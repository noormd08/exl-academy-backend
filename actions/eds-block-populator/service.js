/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const registry = require('../eds-block-registry/registry')
const population = require('./populators')
const { validateBlockData, validatePopulatedEdsJson, EdsBlockJsonError } = require('./validation')

/**
 * Converts ordered Phase 7 semantic results into strict, block-specific render-input JSON.
 * @param {{blockData: object}} input Complete Phase 7 {schemaVersion, demoOnly, source, sections}.
 * @param {{getPopulators?: Function}} [dependencies] Test-only population-map factory.
 * @returns {object} Versioned markers and ordered {block, status, blockJson?, reason?} sections.
 * Occurrences remain distinct; no context building, data selection, I/O or HTML generation.
 */
function populateEdsBlockJson (input, { getPopulators = population.getBlockPopulators } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
    Reflect.ownKeys(input).length !== 1 || !Object.hasOwn(input, 'blockData')) {
    throw new EdsBlockJsonError('Supply only the complete Phase 7 blockData object.')
  }
  validateBlockData(input.blockData)
  const eligible = registry.getRenderableBlocks()
  let mapping
  try {
    registry.validateBlockRegistry(eligible)
    mapping = getPopulators()
  } catch {
    throw new EdsBlockJsonError('Unable to resolve a valid population registry.', 'EDS_POPULATORS_INVALID')
  }
  const names = new Set(eligible.map(block => block.name))
  if (!mapping || typeof mapping !== 'object' || Array.isArray(mapping) ||
    Reflect.ownKeys(mapping).some(name => typeof name !== 'string' || !names.has(name) || typeof mapping[name] !== 'function')) {
    throw new EdsBlockJsonError('Population mappings require exact registry-renderable names and functions.', 'EDS_POPULATORS_INVALID')
  }
  for (const block of eligible) {
    if (!Object.hasOwn(mapping, block.name) || typeof mapping[block.name] !== 'function') {
      throw new EdsBlockJsonError(`Missing population function for ${block.name}.`, 'EDS_POPULATOR_MISSING')
    }
  }
  const blockData = structuredClone(input.blockData)
  const output = {
    schemaVersion: blockData.schemaVersion,
    demoOnly: blockData.demoOnly,
    source: blockData.source,
    sections: blockData.sections.map(section => {
      if (section.status === 'blocked') return { block: section.block, status: section.status, reason: section.reason }
      if (section.status === 'empty') {
        return { block: section.block, status: section.status, reason: section.reason, blockJson: { rows: [] } }
      }
      let blockJson
      try {
        blockJson = mapping[section.block](structuredClone(section.data))
      } catch (error) {
        if (error instanceof EdsBlockJsonError) throw error
        throw new EdsBlockJsonError(`The ${section.block} population function failed.`, 'EDS_POPULATOR_FAILED')
      }
      return { block: section.block, status: section.status, blockJson }
    })
  }
  validatePopulatedEdsJson(output, blockData)
  return structuredClone(output)
}

module.exports = { populateEdsBlockJson }
