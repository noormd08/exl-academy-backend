/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const registry = require('../eds-block-registry/registry')
const { validatePopulatedBlocks } = require('../eds-block-populator/validation')
const renderers = require('./renderers')
const { validateRenderedEdsSections, EdsHtmlRenderError } = require('./validation')

/**
 * Renders validated Phase 8 JSON into raw EDS sections, preserving original occurrence indexes.
 * @param {{populatedBlocks: object}} input Complete Phase 8 envelope, not Phase 7 semantic data.
 * @param {{getRenderers?: Function}} [dependencies] Test-only renderer-map factory.
 * @returns {object} Synthetic markers, sections[{planIndex, block, html}] and
 * omittedSections[{planIndex, block, status, reason}]. No full page shell or I/O.
 */
function renderEdsSections (input, { getRenderers = renderers.getBlockRenderers } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
    Reflect.ownKeys(input).length !== 1 || !Object.hasOwn(input, 'populatedBlocks') ||
    !Object.hasOwn(Object.getOwnPropertyDescriptor(input, 'populatedBlocks'), 'value')) {
    throw new EdsHtmlRenderError('Supply only the complete Phase 8 populatedBlocks object.', 'EDS_HTML_INPUT_INVALID')
  }
  validatePopulatedBlocks(input.populatedBlocks)
  const eligible = registry.getRenderableBlocks()
  let mapping
  try {
    registry.validateBlockRegistry(eligible)
    mapping = getRenderers()
  } catch {
    throw new EdsHtmlRenderError('Unable to resolve a valid block renderer registry.', 'EDS_RENDERERS_INVALID')
  }
  const names = new Set(eligible.map(block => block.name))
  if (!mapping || typeof mapping !== 'object' || Array.isArray(mapping) ||
    Reflect.ownKeys(mapping).some(name => typeof name !== 'string' || !names.has(name) || typeof mapping[name] !== 'function')) {
    throw new EdsHtmlRenderError('Renderer mappings require exact registry-renderable names and functions.', 'EDS_RENDERERS_INVALID')
  }
  for (const block of eligible) {
    if (!Object.hasOwn(mapping, block.name) || typeof mapping[block.name] !== 'function') {
      throw new EdsHtmlRenderError(`Missing HTML renderer for ${block.name}.`, 'EDS_RENDERER_MISSING')
    }
  }
  const populatedBlocks = structuredClone(input.populatedBlocks)
  const output = {
    schemaVersion: populatedBlocks.schemaVersion,
    demoOnly: populatedBlocks.demoOnly,
    source: populatedBlocks.source,
    sections: [],
    omittedSections: []
  }
  populatedBlocks.sections.forEach((section, planIndex) => {
    if (section.status !== 'ready') {
      output.omittedSections.push({ planIndex, block: section.block, status: section.status, reason: section.reason })
      return
    }
    let blockHtml
    try {
      blockHtml = mapping[section.block](structuredClone(section.blockJson))
    } catch (error) {
      if (error instanceof EdsHtmlRenderError) throw error
      throw new EdsHtmlRenderError(`The ${section.block} HTML renderer failed.`, 'EDS_RENDERER_FAILED')
    }
    if (typeof blockHtml !== 'string') throw new EdsHtmlRenderError('A block renderer must return HTML text.')
    output.sections.push({ planIndex, block: section.block, html: `<div>${blockHtml}</div>` })
  })
  validateRenderedEdsSections(output, populatedBlocks)
  return output
}

module.exports = { renderEdsSections }
