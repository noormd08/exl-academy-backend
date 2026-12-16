/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const {
  LEARNING_FIELDS, FACT_LABELS, PERSONALIZED_HERO, HERO_COHORT_LABELS, check, fields, array, text,
  titleField, thirdCell, factFields, validateLearningData, validatePersonalizedHeroData
} = require('../shared/learning-blocks')

function rowCells (row, count) {
  fields(row, ['cells'])
  array(row.cells)
  check(row.cells.length === count, 'Incorrect number of learning-block cells.')
  return row.cells.map(cell => {
    fields(cell, ['content'])
    array(cell.content)
    return cell.content
  })
}

function readContent (contents, level) {
  check(contents.length === 1 || contents.length === 2, 'Content needs a heading and optional description.')
  fields(contents[0], ['type', 'level', 'text'])
  check(contents[0].type === 'heading' && contents[0].level === level, 'Incorrect semantic heading level.')
  text(contents[0].text)
  const result = { title: contents[0].text }
  if (contents.length === 2) {
    fields(contents[1], ['type', 'text'])
    check(contents[1].type === 'paragraph', 'Descriptions must be typed paragraphs.')
    text(contents[1].text, true)
    result.description = contents[1].text
  }
  return result
}

function readValue (contents, required) {
  if (!contents.length) {
    check(!required, 'Missing required scalar cell.')
    return undefined
  }
  check(contents.length === 1, 'Scalar cells need exactly one value.')
  fields(contents[0], ['type', 'value'])
  check(contents[0].type === 'value', 'Incorrect scalar content type.')
  return contents[0].value
}

/** Reconstructs logical fields for independent shape/source validation, without repopulating JSON. */
function readLearningJson (block, json) {
  const hero = block === PERSONALIZED_HERO
  fields(json, ['rows'])
  array(json.rows)
  check(json.rows.length >= (hero ? 1 : 2), 'Ready learning JSON requires its defined intro and item rows.')
  const intro = rowCells(json.rows[0], hero ? 2 : 1)
  const header = readContent(intro[0], hero ? 1 : 2)
  const data = { heading: header.title, items: [] }
  if (hero) {
    check(intro[1].length === 1, 'Hero intro requires schema and status facts.')
    const facts = intro[1][0]
    fields(facts, ['type', 'entries'])
    check(facts.type === 'facts', 'Hero metadata requires named facts.')
    array(facts.entries)
    check([2, 2 + Object.keys(HERO_COHORT_LABELS).length].includes(facts.entries.length), 'Invalid Hero metadata count.')
    for (const entry of facts.entries) {
      fields(entry, ['label', 'value'])
      const cohortField = Object.keys(HERO_COHORT_LABELS).find(field => HERO_COHORT_LABELS[field] === entry.label)
      if (cohortField) {
        data.cohort ??= {}
        check(!Object.hasOwn(data.cohort, cohortField), 'Duplicate cohort metadata.')
        data.cohort[cohortField] = structuredClone(entry.value)
      } else {
        const field = ['schemaVersion', 'status'].find(field => FACT_LABELS[field] === entry.label)
        check(field && !Object.hasOwn(data, field), 'Invalid or duplicate Hero metadata.')
        data[field] = entry.value
      }
    }
  }
  if (Object.hasOwn(header, 'description')) data.description = header.description
  for (const row of json.rows.slice(1)) {
    const cells = rowCells(row, 4)
    if (block === 'learning-stats') {
      const item = {}
      LEARNING_FIELDS[block].forEach((field, index) => {
        const value = readValue(cells[index], field !== 'supporting')
        if (value !== undefined) item[field] = value
      })
      data.items.push(item)
      continue
    }
    const content = readContent(cells[0], 3)
    const item = { [titleField(block)]: content.title }
    if (Object.hasOwn(content, 'description')) item.description = content.description
    check(cells[1].length === 1, 'Named facts require one typed facts item.')
    fields(cells[1][0], ['type', 'entries'])
    check(cells[1][0].type === 'facts', 'Incorrect factual content type.')
    array(cells[1][0].entries)
    const allowed = new Map(factFields(block).map(field => [FACT_LABELS[field], field]))
    for (const entry of cells[1][0].entries) {
      fields(entry, ['label', 'value'])
      const field = allowed.get(entry.label)
      check(field && !Object.hasOwn(item, field), 'Unknown or duplicate factual label.')
      item[field] = structuredClone(entry.value)
    }
    check(cells[2].length <= 1, 'Optional media/related cell has extra content.')
    const third = thirdCell(block)
    if (cells[2].length) {
      const value = cells[2][0]
      if (third === 'image') {
        fields(value, ['type', 'src', 'alt'])
        check(value.type === 'image', 'Incorrect image-cell content.')
        item.image = { src: value.src, alt: value.alt }
      } else {
        fields(value, ['type', 'entries'])
        check(value.type === 'list', 'Related learning and prerequisites must be typed lists.')
        array(value.entries)
        item[third] = value.entries.map(entry => {
          fields(entry, ['kind', 'loId', 'text'])
          return { kind: entry.kind, loId: entry.loId, title: entry.text }
        })
      }
    }
    check(cells[3].length <= (hero || block === 'learning-spotlight' ? 2 : 1), 'Too many supplied actions.')
    cells[3].forEach((value, index) => {
      fields(value, ['type', 'href', 'text'])
      check(value.type === 'link', 'Actions must be typed supplied links.')
      item[index === 0 ? 'action' : 'secondaryAction'] = { href: value.href, label: value.text }
    })
    data.items.push(item)
  }
  if (hero) validatePersonalizedHeroData(data)
  else validateLearningData(block, data)
  return data
}

module.exports = { readLearningJson }
