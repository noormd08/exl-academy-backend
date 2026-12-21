/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const { validatePopulatedBlocks } = require('../eds-block-populator/validation')
const { LEARNING_BLOCKS, PERSONALIZED_HERO, internalUrl, LearningBlockError } = require('../shared/learning-blocks')
const { COURSE_OUTLINE } = require('../shared/course-outline')
const { SUGGESTED_COHORTS } = require('../shared/default-blocks')
const { COLLECTION_BLOCKS } = require('../shared/learning-collections')

class EdsHtmlRenderError extends Error {
  constructor (message, code = 'EDS_HTML_INVALID') {
    super(message)
    this.name = 'EdsHtmlRenderError'
    this.code = code
  }
}

function requireHtml (valid, message) {
  if (!valid) throw new EdsHtmlRenderError(message)
}

function fields (value, expected, location) {
  requireHtml(value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Reflect.ownKeys(value).length === expected.length && expected.every(key =>
      Object.hasOwn(value, key) && Object.hasOwn(Object.getOwnPropertyDescriptor(value, key), 'value')),
  `${location} has missing, unexpected or non-data fields.`)
}

function array (value, location) {
  requireHtml(Array.isArray(value) && Reflect.ownKeys(value).length === value.length + 1 &&
    [...value].every((item, index) => Object.hasOwn(value, index)),
  `${location} must be a dense array without extra properties.`)
}

const ENTITIES = Object.freeze({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })

function decodedAttribute (value, image = false) {
  requireHtml(!/[&<>"']/.test(value.replace(/&(?:amp|lt|gt|quot|#39);/g, '')), 'HTML attributes must be fully escaped.')
  const decoded = value.replace(/&(amp|lt|gt|quot|#39);/g, (match, entity) => ENTITIES[entity])
  if (image !== null) {
    try {
      internalUrl(decoded, image)
    } catch (error) {
      if (!(error instanceof LearningBlockError)) throw error
      throw new EdsHtmlRenderError('Rendered URLs require approved supplied internal destinations.')
    }
  }
  return decoded
}

// Closed grammar for our fixed templates, not a general HTML/browser parser.
function parseSection (html, blockName) {
  requireHtml(typeof html === 'string' && html.length > 0, 'Rendered section HTML must be a non-empty string.')
  const root = { tag: 'root', className: null, children: [] }
  const stack = [root]
  const learning = LEARNING_BLOCKS.includes(blockName) || blockName === PERSONALIZED_HERO || blockName === SUGGESTED_COHORTS || COLLECTION_BLOCKS.includes(blockName)
  const outline = blockName === COURSE_OUTLINE
  let offset = 0
  while (offset < html.length) {
    if (html[offset] === '<') {
      const end = html.indexOf('>', offset)
      requireHtml(end !== -1, 'Rendered HTML contains an incomplete tag.')
      const token = html.slice(offset, end + 1)
      requireHtml(blockName === PERSONALIZED_HERO || !/^<\/?h1>$/.test(token), 'H1 is permitted only in the dedicated personalized Hero.')
      const closing = token.match(outline ? /^<\/(div|h2|h3|h4|p|strong|ul|li|a)>$/
        : learning ? /^<\/(div|h1|h2|h3|p|strong|ul|li|picture|a)>$/ : /^<\/(div|h2|h3|p|strong)>$/)
      if (closing) {
        requireHtml(stack.length > 1 && stack[stack.length - 1].tag === closing[1], 'Rendered HTML has invalid closing-tag nesting.')
        stack.pop()
      } else {
        const plain = token.match(outline ? /^<(div|h2|h3|h4|p|strong|ul|li)>$/
          : learning ? /^<(div|h1|h2|h3|p|strong|ul|li|picture)>$/ : /^<(div|h2|h3|p|strong)>$/)
        const block = token === `<div class="${blockName}">`
        const link = (learning || outline) && token.match(/^<a href="([^"]*)">$/)
        const image = learning && token.match(/^<img src="([^"]*)" alt="([^"]*)">$/)
        requireHtml(plain || block || link || image, 'Rendered HTML contains an unsupported tag, class or attribute.')
        const node = {
          tag: block ? 'div' : link ? 'a' : image ? 'img' : plain[1],
          className: block ? blockName : null,
          children: []
        }
        if (link) node.attributes = { href: decodedAttribute(link[1]) }
        if (image) node.attributes = { src: decodedAttribute(image[1], true), alt: decodedAttribute(image[2], null) }
        stack[stack.length - 1].children.push(node)
        if (!image) stack.push(node)
        requireHtml(stack.length <= (learning || outline ? 8 : 7), 'Rendered HTML exceeds the raw EDS template depth.')
      }
      offset = end + 1
    } else {
      const next = html.indexOf('<', offset)
      const end = next === -1 ? html.length : next
      const raw = html.slice(offset, end)
      requireHtml(!/[&<>"']/.test(raw.replace(/&(?:amp|lt|gt|quot|#39);/g, '')),
        'Rendered text must escape ampersands, angle brackets, quotes and apostrophes.')
      const decoded = raw.replace(/&(amp|lt|gt|quot|#39);/g, (match, entity) => ENTITIES[entity])
      stack[stack.length - 1].children.push(decoded)
      offset = end
    }
  }
  requireHtml(stack.length === 1 && root.children.length === 1, 'Rendered HTML must contain one complete raw section.')
  return root.children[0]
}

function element (node, tag, count, className = null) {
  requireHtml(node && typeof node === 'object' && node.tag === tag && node.className === className &&
    node.children.length === count, 'Rendered element does not match its block-specific tag, attributes or child count.')
}

function textElement (node, tag, text) {
  element(node, tag, text === '' ? 0 : 1)
  requireHtml(text === '' || node.children[0] === text, 'Rendered text does not preserve the validated input value.')
}

function contentElements (nodes, contents, hero) {
  let index = 0
  for (const item of contents) {
    if (item.type === 'heading') textElement(nodes[index++], hero ? 'h2' : 'h3', item.text)
    else if (item.type === 'paragraph') textElement(nodes[index++], 'p', item.text)
    else if (item.type === 'facts') {
      for (const entry of item.entries) {
        const paragraph = nodes[index++]
        element(paragraph, 'p', 2)
        textElement(paragraph.children[0], 'strong', `${entry.label}:`)
        const value = Array.isArray(entry.value) ? entry.value.join(', ') : String(entry.value)
        requireHtml(paragraph.children[1] === ` ${value}`, 'Rendered facts must preserve their source values and explicit array display order.')
      }
    } else throw new EdsHtmlRenderError('Unsupported structured content reached HTML validation.')
  }
  requireHtml(nodes.length === index, 'Rendered HTML contains unexpected content.')
}

function rowElements (node, cells, hero = false) {
  element(node, 'div', cells.length)
  cells.forEach((cell, index) => {
    const contents = cell.content
    const child = node.children[index]
    requireHtml(child && typeof child === 'object' && child.tag === 'div' && child.className === null,
      'Raw EDS rows must contain only unadorned div cells.')
    contentElements(child.children, contents, hero)
  })
}

function learningContent (nodes, contents) {
  let index = 0
  for (const item of contents) {
    if (item.type === 'heading') textElement(nodes[index++], `h${item.level}`, item.text)
    else if (item.type === 'paragraph') textElement(nodes[index++], 'p', item.text)
    else if (item.type === 'value') {
      const value = item.value === null ? '' : String(item.value)
      if (value !== '') requireHtml(nodes[index++] === value, 'Scalar content must retain its exact value.')
    } else if (item.type === 'facts') {
      for (const entry of item.entries) {
        const paragraph = nodes[index++]
        element(paragraph, 'p', entry.value === null ? 1 : 2)
        textElement(paragraph.children[0], 'strong', `${entry.label}:`)
        if (entry.value !== null) {
          const value = Array.isArray(entry.value) ? entry.value.join(', ') : String(entry.value)
          requireHtml(paragraph.children[1] === ` ${value}`, 'Named facts must retain exact nullable source values.')
        }
      }
    } else if (item.type === 'list') {
      if (item.entries.length) {
        const list = nodes[index++]
        element(list, 'ul', item.entries.length)
        item.entries.forEach((entry, offset) => textElement(list.children[offset], 'li', entry.text))
      }
    } else if (item.type === 'image') {
      const picture = nodes[index++]
      element(picture, 'picture', 1)
      element(picture.children[0], 'img', 0)
      const attributes = picture.children[0].attributes
      requireHtml(attributes && attributes.src === item.src && attributes.alt === item.alt &&
        Object.keys(attributes).length === 2, 'Image attributes must preserve their approved source.')
    } else if (item.type === 'id-list') {
      const list = nodes[index++]
      element(list, 'ul', item.entries.length)
      item.entries.forEach((entry, offset) => textElement(list.children[offset], 'li', entry.id))
    } else if (item.type === 'link') {
      const paragraph = nodes[index++]
      element(paragraph, 'p', 1)
      textElement(paragraph.children[0], 'a', item.text)
      requireHtml(paragraph.children[0].attributes?.href === item.href &&
        Object.keys(paragraph.children[0].attributes).length === 1, 'Actions must preserve their supplied destination.')
    } else throw new EdsHtmlRenderError('Unsupported structured learning content.')
  }
  requireHtml(index === nodes.length, 'Unexpected learning content was rendered.')
}

function validateSectionHtml (html, source) {
  const section = parseSection(html, source.block)
  element(section, 'div', 1)
  const block = section.children[0]
  if (LEARNING_BLOCKS.includes(source.block) || source.block === PERSONALIZED_HERO || source.block === COURSE_OUTLINE || source.block === SUGGESTED_COHORTS || COLLECTION_BLOCKS.includes(source.block)) {
    element(block, 'div', source.blockJson.rows.length, source.block)
    source.blockJson.rows.forEach((row, rowIndex) => {
      element(block.children[rowIndex], 'div', row.cells.length)
      row.cells.forEach((cell, cellIndex) => {
        const node = block.children[rowIndex].children[cellIndex]
        requireHtml(node && node.tag === 'div' && node.className === null, 'Learning cells require plain DIV wrappers.')
        learningContent(node.children, cell.content)
      })
    })
  } else if (source.block === 'hero') {
    element(block, 'div', 1, 'hero')
    rowElements(block.children[0], [{ content: source.blockJson.text }], true)
  } else {
    const rows = source.blockJson.rows
    element(block, 'div', rows.length, source.block)
    rows.forEach((row, index) => rowElements(block.children[index], row.cells))
  }
}

/** Validates exact raw EDS nesting, escaped source content and indexed rendering/omission order. */
function validateRenderedEdsSections (output, populatedBlocks) {
  validatePopulatedBlocks(populatedBlocks)
  fields(output, ['schemaVersion', 'demoOnly', 'source', 'sections', 'omittedSections'], 'Rendering output')
  requireHtml(output.schemaVersion === populatedBlocks.schemaVersion &&
    output.demoOnly === populatedBlocks.demoOnly && output.source === populatedBlocks.source,
  'Rendering output must preserve the validated synthetic metadata.')
  array(output.sections, 'Rendered sections')
  array(output.omittedSections, 'Omitted sections')
  let rendered = 0
  let omitted = 0
  populatedBlocks.sections.forEach((source, planIndex) => {
    if (source.status === 'ready') {
      const section = output.sections[rendered++]
      fields(section, ['planIndex', 'block', 'html'], 'Rendered section')
      requireHtml(section.planIndex === planIndex && section.block === source.block,
        'Rendered section order and original plan indexes must be preserved.')
      validateSectionHtml(section.html, source)
    } else {
      const section = output.omittedSections[omitted++]
      fields(section, ['planIndex', 'block', 'status', 'reason'], 'Omitted section')
      requireHtml(section.planIndex === planIndex && section.block === source.block &&
        section.status === source.status && section.reason === source.reason,
      'Omissions must preserve the original plan index, block, status and reason.')
    }
  })
  requireHtml(output.sections.length === rendered && output.omittedSections.length === omitted,
    'Every original occurrence must have exactly one rendering or omission record.')
}

module.exports = { validateSectionHtml, validateRenderedEdsSections, EdsHtmlRenderError }
