/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const { fields, array, check } = require('../shared/learning-blocks')
const {
  META_FACTS, PROVENANCE_FACTS, CONTEXT_FACTS, BINDING_FACTS, CURRICULUM_FACTS,
  COMMON_FACTS, EVIDENCE_FACTS, SECTION_FACTS, ITEM_FACTS, validateCourseOutlineData
} = require('../shared/course-outline')

function cells (row) {
  fields(row, ['cells'])
  array(row.cells)
  check(row.cells.length === 4, 'Every outline row requires exactly four physical cells.')
  return row.cells.map(cell => {
    fields(cell, ['content'])
    array(cell.content)
    return cell.content
  })
}

function content (values, level) {
  check(values.length === 1 || values.length === 2, 'Outline content requires a heading and optional paragraph.')
  fields(values[0], ['type', 'level', 'text'])
  check(values[0].type === 'heading' && values[0].level === level, 'Incorrect outline heading level.')
  let description = null
  if (values.length === 2) {
    fields(values[1], ['type', 'text'])
    check(values[1].type === 'paragraph', 'Outline descriptions must be typed paragraphs.')
    description = values[1].text
  }
  return { title: values[0].text, description }
}

function readFacts (values) {
  check(values.length === 1, 'Outline metadata requires one typed facts collection.')
  fields(values[0], ['type', 'entries'])
  check(values[0].type === 'facts', 'Outline metadata requires named facts.')
  array(values[0].entries)
  const result = new Map()
  for (const entry of values[0].entries) {
    fields(entry, ['label', 'value'])
    check(typeof entry.label === 'string' && !result.has(entry.label), 'Duplicate or invalid outline fact label.')
    result.set(entry.label, structuredClone(entry.value))
  }
  return result
}

function take (facts, label) {
  check(facts.has(label), 'Missing required outline fact.')
  const value = facts.get(label)
  facts.delete(label)
  return value
}

function group (facts, labels) {
  return Object.fromEntries(Object.entries(labels).map(([field, label]) => [field, take(facts, label)]))
}

function flag (facts, label) {
  const value = take(facts, label)
  check(value === 'true' || value === 'false', 'Outline availability flags must be exact boolean text.')
  return value === 'true'
}

function common (facts) {
  return { ...group(facts, COMMON_FACTS), progressEvidence: group(facts, EVIDENCE_FACTS) }
}

function refs (values) {
  if (!values.length) return []
  check(values.length === 1, 'Outline child references require one typed ID list.')
  fields(values[0], ['type', 'entries'])
  check(values[0].type === 'id-list', 'Outline children require explicit ID references.')
  array(values[0].entries)
  check(values[0].entries.length > 0, 'Known empty outline children require an empty cell.')
  return values[0].entries.map(entry => {
    fields(entry, ['id'])
    check(typeof entry.id === 'string', 'Child reference must be a stable ID.')
    return entry.id
  })
}

function action (values) {
  if (!values.length) return null
  check(values.length === 1, 'Outline actions require exactly one supplied link.')
  fields(values[0], ['type', 'href', 'text'])
  check(values[0].type === 'link', 'Outline action must be a typed link.')
  return { href: values[0].href, label: values[0].text }
}

/** Independent reconstruction follows explicit child IDs and parent facts, never repopulates JSON. */
function readCourseOutlineJson (json) {
  fields(json, ['rows'])
  array(json.rows)
  check(json.rows.length > 0, 'Outline requires its header row even for a truthful non-ready preview.')
  const header = cells(json.rows[0])
  const body = content(header[0], 2)
  const facts = readFacts(header[1])
  check(take(facts, 'Row kind') === 'header', 'Outline header must be first and unique.')
  const data = { ...group(facts, META_FACTS), heading: body.title, message: body.description }
  check(data.demoOnly === 'true' || data.demoOnly === 'false', 'Demo marker must use exact boolean text.')
  data.demoOnly = data.demoOnly === 'true'
  for (const [field, label, labels] of [
    ['provenance', 'Provenance available', PROVENANCE_FACTS],
    ['context', 'Context available', CONTEXT_FACTS],
    ['binding', 'Binding available', BINDING_FACTS],
    ['curriculum', 'Curriculum available', CURRICULUM_FACTS]
  ]) data[field] = flag(facts, label) ? group(facts, labels) : null
  if (data.context !== null) Object.assign(data.context, common(facts), { action: action(header[3]) })
  else check(header[3].length === 0, 'No context can supply a See courses action.')
  check(facts.size === 0, 'Unknown outline header fact.')
  const sections = refs(header[2])
  check(data.curriculum !== null || sections.length === 0, 'Unavailable curriculum cannot declare sections.')
  if (data.curriculum !== null) data.curriculum.sections = []
  let index = 1
  for (const sectionId of sections) {
    const row = cells(json.rows[index++])
    const body = content(row[0], 3)
    const facts = readFacts(row[1])
    check(take(facts, 'Row kind') === 'section', 'Expected an explicit outline section row.')
    const section = { ...group(facts, SECTION_FACTS), ...body }
    check(section.id === sectionId, 'Section row must match its explicit header child reference.')
    const available = flag(facts, 'Lessons available')
    Object.assign(section, common(facts))
    check(facts.size === 0 && row[3].length === 0, 'Section contains unknown facts or an unsupported action.')
    const items = refs(row[2])
    check(available || items.length === 0, 'Unknown child detail cannot declare items.')
    section.lessons = available ? [] : null
    for (const itemId of items) {
      const row = cells(json.rows[index++])
      const body = content(row[0], 4)
      const facts = readFacts(row[1])
      check(take(facts, 'Row kind') === 'lesson', 'Expected an explicit outline lesson/activity row.')
      const item = { ...group(facts, ITEM_FACTS), ...body, ...common(facts), action: action(row[3]) }
      check(item.id === itemId && item.sectionId === section.id, 'Item must match its explicit child reference and parent.')
      check(facts.size === 0 && row[2].length === 0, 'Item contains unknown facts or unsupported nested data.')
      section.lessons.push(item)
    }
    data.curriculum.sections.push(section)
  }
  check(index === json.rows.length, 'Outline has missing, extra, duplicated or reordered source rows.')
  validateCourseOutlineData(data)
  return data
}

module.exports = { readCourseOutlineJson }
