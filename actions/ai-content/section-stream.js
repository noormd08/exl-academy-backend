/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const { EdsPlanValidationError } = require('../eds-block-planner/validation')

class GuideFormatError extends EdsPlanValidationError {}

class GuideSectionStream {
  constructor () {
    this.buffer = ''
    this.length = 0
    this.count = 0
    this.fenced = false
  }

  parse (text, final = false) {
    if (!text.trim()) throw new GuideFormatError('A streamed guide section is empty.')
    this.count++
    if (this.count > 5) throw new GuideFormatError('Guide response has too many sections.')
    let json = text.trim()
    let fenced = this.fenced
    const opening = json.match(/^```(?:json)?[ \t]*\r?\n/i)
    if (opening) {
      if (fenced) throw new GuideFormatError('A streamed guide section has a nested code fence.')
      fenced = true
      json = json.slice(opening[0].length).trim()
    }
    const closing = json.match(/\r?\n```[ \t]*$/)
    if (closing) {
      if (!fenced) throw new GuideFormatError('A streamed guide section has an unexpected code fence.')
      fenced = false
      json = json.slice(0, closing.index).trim()
    }
    if (final && fenced) throw new GuideFormatError('The streamed guide code fence is not closed.')
    try {
      const section = JSON.parse(json)
      this.fenced = fenced
      return section
    } catch (error) {
      const trimmed = text.trim()
      const shape = trimmed.startsWith('```') ? 'code-fence'
        : trimmed.startsWith('{') ? 'object' : trimmed.startsWith('[') ? 'array' : 'other'
      const position = typeof error.message === 'string'
        ? error.message.match(/\bposition (\d+)\b/)?.[1] : undefined
      const incomplete = typeof error.message === 'string' && /^Unexpected end of JSON input/.test(error.message)
      const categories = [
        [/^Unexpected non-whitespace character/, 'trailing-content'],
        [/^Expected ',' or '}'/, 'object-delimiter'],
        [/^Expected ',' or '\]'/, 'array-delimiter'],
        [/^Expected ':'/, 'missing-colon'],
        [/^Expected (?:double-quoted )?property name/, 'property-name'],
        [/^Unexpected token/, 'unexpected-token']
      ]
      const reason = incomplete ? 'unexpected-end'
        : categories.find(([pattern]) => pattern.test(error.message))?.[1] ?? 'other'
      throw new GuideFormatError(`A streamed guide section is invalid JSON (shape: ${shape}, length: ${text.length}, JSON length: ${json.length}${position === undefined ? '' : `, position: ${position}`}, reason: ${reason}).`)
    }
  }

  feed (chunk) {
    if (typeof chunk !== 'string') throw new EdsPlanValidationError('Invalid streamed guide text.')
    this.length += chunk.length
    if (this.length > 30000) throw new EdsPlanValidationError('Guide response exceeds the size limit.')
    this.buffer += chunk
    const sections = []
    let separator
    while ((separator = this.buffer.match(/(?:^|\r?\n)[ \t]*===[ \t]*\r?\n/))) {
      sections.push(this.parse(this.buffer.slice(0, separator.index)))
      this.buffer = this.buffer.slice(separator.index + separator[0].length)
    }
    return sections
  }

  finish () {
    const section = this.parse(this.buffer, true)
    this.buffer = ''
    return section
  }
}

module.exports = { GuideSectionStream, GuideFormatError }
