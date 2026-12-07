/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const {
  META_FACTS, PROVENANCE_FACTS, CONTEXT_FACTS, BINDING_FACTS, CURRICULUM_FACTS,
  COMMON_FACTS, EVIDENCE_FACTS, SECTION_FACTS, ITEM_FACTS, validateCourseOutlineData
} = require('../shared/course-outline')

const fact = (label, value) => ({ label, value })
const facts = (labels, value) => Object.entries(labels).map(([field, label]) => fact(label, structuredClone(value[field])))
const common = value => [...facts(COMMON_FACTS, value), ...facts(EVIDENCE_FACTS, value.progressEvidence)]
const refs = records => records.length ? [{ type: 'id-list', entries: records.map(record => ({ id: record.id })) }] : []

function row (level, title, description, entries, children = [], action = null) {
  const content = [{ type: 'heading', level, text: title }]
  if (description !== null) content.push({ type: 'paragraph', text: description })
  return { cells: [
    { content },
    { content: [{ type: 'facts', entries }] },
    { content: children },
    { content: action === null ? [] : [{ type: 'link', href: action.href, text: action.label }] }
  ] }
}

function populateCourseOutlineBlock (data) {
  validateCourseOutlineData(data)
  const header = [fact('Row kind', 'header'), ...facts(META_FACTS, { ...data, demoOnly: String(data.demoOnly) })]
  for (const [field, label, labels] of [
    ['provenance', 'Provenance available', PROVENANCE_FACTS],
    ['context', 'Context available', CONTEXT_FACTS],
    ['binding', 'Binding available', BINDING_FACTS],
    ['curriculum', 'Curriculum available', CURRICULUM_FACTS]
  ]) {
    header.push(fact(label, String(data[field] !== null)))
    if (data[field] !== null) header.push(...facts(labels, data[field]))
  }
  if (data.context !== null) header.push(...common(data.context))
  const rows = [row(2, data.heading, data.message, header,
    refs(data.curriculum?.sections || []), data.context?.action ?? null)]
  for (const section of data.curriculum?.sections || []) {
    rows.push(row(3, section.title, section.description, [
      fact('Row kind', 'section'), ...facts(SECTION_FACTS, section),
      fact('Lessons available', String(section.lessons !== null)), ...common(section)
    ], refs(section.lessons || [])))
    for (const item of section.lessons || []) {
      rows.push(row(4, item.title, item.description, [
        fact('Row kind', 'lesson'), ...facts(ITEM_FACTS, item), ...common(item)
      ], [], item.action))
    }
  }
  return { rows }
}

module.exports = { populateCourseOutlineBlock }
