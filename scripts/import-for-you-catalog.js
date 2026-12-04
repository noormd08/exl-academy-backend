/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const { readFileSync, writeFileSync } = require('node:fs')
const path = require('node:path')

function parseRawCatalog (source) {
  const documents = []
  let start = -1
  let depth = 0
  let quoted = false
  let escaped = false
  try {
    for (let i = 0; i < source.length; i++) {
      const character = source[i]
      if (start === -1) {
        if (/\s/.test(character)) continue
        if (character !== '{') throw new Error('Expected an object')
        start = i
        depth = 1
      } else if (quoted) {
        if (escaped) escaped = false
        else if (character === '\\') escaped = true
        else if (character === '"') quoted = false
      } else if (character === '"') {
        quoted = true
      } else if (character === '{' || character === '[') {
        depth++
      } else if (character === '}' || character === ']') {
        depth--
        if (depth === 0) {
          documents.push(JSON.parse(source.slice(start, i + 1)))
          start = -1
        }
      }
    }
    if (start !== -1 || !documents.length) throw new Error('Incomplete catalog')
    if (documents.some(document => !Array.isArray(document.data))) throw new Error('Missing data')
  } catch {
    throw new Error('The ALM capture is invalid.')
  }

  const items = new Map()
  const topLevel = documents.flatMap(document => document.data)
  const includedCourses = documents.flatMap(document => Array.isArray(document.included)
    ? document.included.filter(item => item?.type === 'learningObject' && item.attributes?.loType === 'course')
    : [])
  for (const item of [...topLevel, ...includedCourses]) {
    if (!item || !['searchResult', 'learningObject'].includes(item.type) || typeof item.id !== 'string') continue
    const attributes = item.attributes || {}
    const localized = Array.isArray(attributes.localizedMetadata) ? attributes.localizedMetadata : []
    const metadata = localized.find(entry => typeof entry?.locale === 'string' && entry.locale.startsWith('en')) || localized[0] || {}
    const title = attributes.name || metadata.name
    if (typeof title !== 'string' || !title.trim() || items.has(item.id)) continue
    const description = attributes.description || metadata.description || ''
    const type = attributes.modelSubType || attributes.loType
    if (!['course', 'learningProgram'].includes(type)) throw new Error('The capture contains an unsupported learning item type.')
    items.set(item.id, {
      id: item.id,
      title: title.trim(),
      description: typeof description === 'string' ? description.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() : '',
      typeLabel: type === 'course' ? 'Course' : 'Learning program'
    })
  }
  if (!items.size) throw new Error('The ALM capture contains no usable learning items.')
  const all = [...items.values()]
  if (all.some(item => /https?:\/\/|cp_oauth_jwt|bearer\s|access_token/i.test(`${item.id} ${item.title} ${item.description}`))) {
    throw new Error('A learning item contains a URL or possible credential. Review the capture before importing.')
  }
  return {
    courses: all.filter(item => item.typeLabel === 'Course'),
    learningPrograms: all.filter(item => item.typeLabel === 'Learning program')
  }
}

function main () {
  const source = readFileSync(path.join(__dirname, 'test.json'), 'utf8')
  const catalog = parseRawCatalog(source)
  writeFileSync(path.join(__dirname, 'for-you-catalog.json'), `${JSON.stringify(catalog, null, 2)}\n`, { flag: 'wx', mode: 0o600 })
  console.log(`Created local catalog with ${catalog.courses.length} courses and ${catalog.learningPrograms.length} learning programs.`)
}

if (require.main === module) {
  try {
    main()
  } catch (error) {
    if (error.code === 'EEXIST') console.error('The local catalog already exists; it was not overwritten.')
    else if (error.code === 'ENOENT') console.error('The ALM capture could not be read.')
    else console.error(error.message)
    process.exitCode = 1
  }
}

module.exports = { parseRawCatalog }
