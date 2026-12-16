/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const assert = require('node:assert/strict')
const { validateRenderingPlan } = require('../eds-block-registry/rendering-plan')
const { isRecord, SUMMARY_FIELDS } = require('../eds-block-orchestrator/validation')
const { SUMMARY_GROUPS, SUMMARY_LABELS, CARD_LABELS } = require('./populators')
const {
  LEARNING_BLOCKS, EMPTY_REASONS, PERSONALIZED_HERO, LearningBlockError,
  validateLearningData, validatePersonalizedHeroData
} = require('../shared/learning-blocks')
const { readLearningJson } = require('./learning-validation')
const { COURSE_OUTLINE, validateCourseOutlineData } = require('../shared/course-outline')
const { readCourseOutlineJson } = require('./course-outline-validation')
const { SUGGESTED_COHORTS, validateSuggestedCohortsData, readSuggestedCohortsJson } = require('../shared/default-blocks')
const { COLLECTION_BLOCKS, validateCollectionData, readCollectionJson } = require('../shared/learning-collections')

class EdsBlockJsonError extends Error {
  constructor (message, code = 'EDS_BLOCK_JSON_INVALID') {
    super(message)
    this.name = 'EdsBlockJsonError'
    this.code = code
  }
}

function requireJson (valid, message) {
  if (!valid) throw new EdsBlockJsonError(message)
}

function learningCheck (validate) {
  try {
    return validate()
  } catch (error) {
    if (!(error instanceof LearningBlockError)) throw error
    throw new EdsBlockJsonError(error.message)
  }
}

function fields (value, required, optional = [], location = 'Object') {
  requireJson(isRecord(value), `${location} must be an object.`)
  const allowed = new Set([...required, ...optional])
  requireJson(required.every(key => Object.hasOwn(value, key)) &&
    Reflect.ownKeys(value).every(key => typeof key === 'string' && allowed.has(key) &&
      Object.hasOwn(Object.getOwnPropertyDescriptor(value, key), 'value')),
  `${location} has missing, unexpected or non-data properties.`)
}

function array (value, location, length) {
  requireJson(Array.isArray(value) && Reflect.ownKeys(value).length === value.length + 1 &&
    [...value].every((item, index) => Object.hasOwn(value, index)),
  `${location} must be a dense JSON array without extra properties.`)
  if (length !== undefined) requireJson(value.length === length, `${location} must contain exactly ${length} entries.`)
}

function text (value, location, allowBlank = false) {
  requireJson(typeof value === 'string' && (allowBlank || value.trim().length > 0),
    `${location} must be ${allowBlank ? 'a' : 'a non-empty'} text string.`)
  requireJson(!/[<>]|https?:\/\/|(?:javascript|data):/i.test(value),
    `${location} must not contain markup or URL values.`)
}

function equal (actual, expected, message) {
  try {
    assert.deepEqual(structuredClone(actual), structuredClone(expected))
  } catch (error) {
    if (!(error instanceof assert.AssertionError) && error?.name !== 'DataCloneError') throw error
    throw new EdsBlockJsonError(message)
  }
}

function envelope (value, location) {
  fields(value, ['schemaVersion', 'demoOnly', 'source', 'sections'], [], location)
  requireJson(value.schemaVersion === 1 && value.demoOnly === true && value.source === 'synthetic-demo',
    `${location} must preserve schemaVersion 1, demoOnly true and synthetic-demo source.`)
  array(value.sections, `${location}.sections`)
  const names = [...value.sections].map((section, index) => {
    requireJson(isRecord(section) && typeof section.block === 'string', `${location}.sections[${index}] requires a block name.`)
    return section.block
  })
  validateRenderingPlan({ schemaVersion: value.schemaVersion, blocks: names })
}

function reason (value) {
  requireJson(typeof value === 'string' && /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/.test(value),
    'Empty or blocked sections require a machine-readable reason.')
}

function validateCardsData (data) {
  fields(data, ['items'], [], 'Cards data')
  array(data.items, 'Cards items')
  requireJson(data.items.length > 0, 'Ready Cards must have at least one semantic item.')
  const ids = new Set()
  for (const item of data.items) {
    fields(item, ['loId', 'title', 'type', 'state', 'progressPercent'], ['description'], 'Cards item')
    requireJson(['course', 'learningProgram'].includes(item.type) && typeof item.loId === 'string' &&
      /^(course|learningProgram):[A-Za-z0-9_-]+$/.test(item.loId) && item.loId.startsWith(`${item.type}:`),
    'Cards learning-object ID and type must have matching exact prefixes.')
    requireJson(!ids.has(item.loId), 'Cards semantic items must not duplicate a learning-object ID.')
    ids.add(item.loId)
    text(item.title, 'Cards title')
    if (Object.hasOwn(item, 'description')) text(item.description, 'Cards description', true)
    requireJson(['ENROLLED', 'STARTED', 'COMPLETED'].includes(item.state), 'Invalid Cards activity state.')
    const progress = item.progressPercent
    requireJson(Number.isFinite(progress) && progress >= 0 && progress <= 100, 'Cards progress must be numeric and between 0 and 100.')
    requireJson((item.state === 'ENROLLED' && progress === 0) ||
      (item.state === 'STARTED' && progress > 0 && progress < 100) ||
      (item.state === 'COMPLETED' && progress === 100),
    'Cards state and progress must retain the Phase 2 definitions.')
  }
}

function validateColumnsData (data) {
  fields(data, SUMMARY_GROUPS.map(group => group.field), [], 'Columns data')
  for (const { field } of SUMMARY_GROUPS) {
    const counts = data[field]
    fields(counts, [...SUMMARY_FIELDS], [], `Columns ${field} summary`)
    requireJson(SUMMARY_FIELDS.every(key => Number.isSafeInteger(counts[key]) && counts[key] >= 0),
      'Columns summary counts must be non-negative safe integers.')
    requireJson(counts.enrolled + counts.started + counts.completed === counts.activityTotal &&
      counts.activityTotal <= counts.catalogTotal, 'Columns state counts must agree with activity and catalog totals.')
  }
  requireJson(SUMMARY_FIELDS.every(field => data.courses[field] + data.learningPrograms[field] === data.overall[field]),
    'Columns overall counts must equal the course and program counts.')
}

function validateHeroData (data) {
  fields(data, ['personaId', 'jobRole', 'interests'], ['simulatedSkills'], 'Hero data')
  text(data.personaId, 'Hero persona')
  text(data.jobRole, 'Hero job role')
  for (const field of ['interests', 'simulatedSkills']) {
    if (!Object.hasOwn(data, field)) continue
    array(data[field], `Hero ${field}`)
    data[field].forEach(value => text(value, `Hero ${field} item`))
  }
}

/** Validates the standalone Phase 7 semantic contract; original catalog provenance remains Phase 7's responsibility. */
function validateBlockData (blockData) {
  envelope(blockData, 'Phase 7 blockData')
  for (const section of blockData.sections) {
    requireJson(['ready', 'empty', 'blocked'].includes(section.status), 'Invalid semantic section status.')
    fields(section, ['block', 'status', 'data'], section.status === 'ready' ? [] : ['reason'], 'Semantic section')
    if (section.block === COURSE_OUTLINE) {
      requireJson(section.status === 'ready' ||
        (section.status === 'blocked' && section.reason === 'curriculum_source_unavailable' && section.data === null),
      'Outline source states require a valid internal preview or an absent-source omission.')
      if (section.status === 'ready') learningCheck(() => validateCourseOutlineData(section.data))
      continue
    }
    requireJson(section.block !== PERSONALIZED_HERO || section.status === 'ready', 'The mandatory Hero must remain renderable, including with zero cards.')
    if (section.status === 'blocked') {
      reason(section.reason)
      requireJson(section.data === null, 'Blocked semantic data must be null.')
    } else if (section.status === 'empty') {
      reason(section.reason)
      if (LEARNING_BLOCKS.includes(section.block)) {
        requireJson(section.reason === EMPTY_REASONS[section.block], 'Incorrect empty learning-block reason.')
        learningCheck(() => validateLearningData(section.block, section.data, true))
        continue
      }
      requireJson(section.block === 'cards' && section.reason === 'no_learner_activity', 'Only Cards has a valid empty semantic result.')
      fields(section.data, ['items'], [], 'Empty Cards data')
      array(section.data.items, 'Empty Cards items', 0)
    } else if (COLLECTION_BLOCKS.includes(section.block)) learningCheck(() => validateCollectionData(section.block, section.data))
    else if (section.block === SUGGESTED_COHORTS) learningCheck(() => validateSuggestedCohortsData(section.data))
    else if (section.block === PERSONALIZED_HERO) learningCheck(() => validatePersonalizedHeroData(section.data))
    else if (LEARNING_BLOCKS.includes(section.block)) learningCheck(() => validateLearningData(section.block, section.data))
    else if (section.block === 'cards') validateCardsData(section.data)
    else if (section.block === 'columns') validateColumnsData(section.data)
    else if (section.block === 'hero') validateHeroData(section.data)
    else throw new EdsBlockJsonError('No semantic population contract exists for this eligible block.')
  }
}

function heading (item, level, value) {
  fields(item, ['type', 'level', 'text'], [], 'Heading content')
  requireJson(item.type === 'heading' && item.level === level, 'Incorrect block-specific heading type or level.')
  text(item.text, 'Heading text')
  equal(item.text, value, 'Heading text must preserve its source or approved display label.')
}

function facts (item, expected) {
  fields(item, ['type', 'entries'], [], 'Facts content')
  requireJson(item.type === 'facts', 'Expected labeled text facts, not an unsupported content item.')
  array(item.entries, 'Facts entries', expected.length)
  for (const [index, entry] of item.entries.entries()) {
    fields(entry, ['label', 'value'], [], 'Fact entry')
    text(entry.label, 'Fact label')
    const value = entry.value
    if (Array.isArray(value)) {
      array(value, 'Fact text values')
      value.forEach(item => text(item, 'Fact text value'))
    } else if (typeof value === 'number') requireJson(Number.isFinite(value), 'Fact numbers must be finite.')
    else text(value, 'Fact text value')
    equal(entry, expected[index], 'Labeled facts must preserve their exact source values and order.')
  }
}

function cells (row, count) {
  fields(row, ['cells'], [], 'Block row')
  array(row.cells, 'Row cells', count)
  return row.cells
}

function content (cell, count) {
  fields(cell, ['content'], [], 'Block cell')
  array(cell.content, 'Cell content', count)
  return cell.content
}

function validateCardsJson (blockJson, data, empty) {
  fields(blockJson, ['rows'], [], 'Cards blockJson')
  array(blockJson.rows, 'Cards rows', empty ? 0 : data.items.length)
  if (empty) return
  for (const [index, item] of data.items.entries()) {
    const hasDescription = Object.hasOwn(item, 'description')
    const items = content(cells(blockJson.rows[index], 1)[0], hasDescription ? 3 : 2)
    heading(items[0], 3, item.title)
    if (hasDescription) {
      fields(items[1], ['type', 'text'], [], 'Description paragraph')
      requireJson(items[1].type === 'paragraph', 'Cards description must use paragraph content.')
      text(items[1].text, 'Cards paragraph', true)
      equal(items[1].text, item.description, 'Cards description must be preserved, including blank values.')
    }
    facts(items[items.length - 1], Object.entries(CARD_LABELS).map(([field, label]) => ({ label, value: item[field] })))
  }
}

function validateColumnsJson (blockJson, data) {
  fields(blockJson, ['rows'], [], 'Columns blockJson')
  array(blockJson.rows, 'Columns rows', 1)
  const rowCells = cells(blockJson.rows[0], 3)
  for (const [index, { field, heading: label }] of SUMMARY_GROUPS.entries()) {
    const items = content(rowCells[index], 2)
    heading(items[0], 3, label)
    facts(items[1], Object.entries(SUMMARY_LABELS).map(([key, label]) => ({ label, value: data[field][key] })))
  }
}

function validateHeroJson (blockJson, data) {
  fields(blockJson, ['text'], [], 'Hero blockJson')
  array(blockJson.text, 'Hero rich-text content', 2)
  heading(blockJson.text[0], 2, data.jobRole)
  const entries = [
    { label: 'Persona', value: data.personaId },
    { label: 'Interests', value: data.interests }
  ]
  if (Object.hasOwn(data, 'simulatedSkills')) entries.push({ label: 'Simulated skills', value: data.simulatedSkills })
  facts(blockJson.text[1], entries)
}

/** Validates block-specific shapes and source equality, including occurrence/status/reason preservation. */
function validatePopulatedEdsJson (output, blockData) {
  validateBlockData(blockData)
  envelope(output, 'Populated EDS JSON')
  array(output.sections, 'Populated sections', blockData.sections.length)
  for (const [index, section] of output.sections.entries()) {
    const source = blockData.sections[index]
    requireJson(section.block === source.block && section.status === source.status, 'Populated sections must preserve block order and semantic statuses.')
    const blocked = source.status === 'blocked'
    fields(section, ['block', 'status', ...(blocked ? ['reason'] : ['blockJson'])],
      source.status === 'empty' ? ['reason'] : [], 'Populated section')
    if (source.status !== 'ready') {
      reason(section.reason)
      equal(section.reason, source.reason, 'Empty/blocked reasons must be preserved.')
    }
    if (blocked) continue
    if (COLLECTION_BLOCKS.includes(source.block)) {
      equal(learningCheck(() => readCollectionJson(source.block, section.blockJson)), source.data,
        'Default collections must preserve their selected-learner source projection.')
    } else if (source.block === SUGGESTED_COHORTS) {
      equal(learningCheck(() => readSuggestedCohortsJson(section.blockJson)), source.data,
        'Cohort suggestions must preserve their trusted source projection.')
    } else if (source.block === COURSE_OUTLINE) {
      equal(learningCheck(() => readCourseOutlineJson(section.blockJson)), source.data,
        'Populated outline must preserve the exact source projection.')
    } else if (LEARNING_BLOCKS.includes(source.block) || source.block === PERSONALIZED_HERO) {
      if (source.status === 'empty') {
        fields(section.blockJson, ['rows'])
        array(section.blockJson.rows, 'Empty learning rows', 0)
      } else equal(learningCheck(() => readLearningJson(source.block, section.blockJson)), source.data,
        'Populated learning fields must preserve their semantic source.')
    } else if (source.block === 'cards') validateCardsJson(section.blockJson, source.data, source.status === 'empty')
    else if (source.block === 'columns') validateColumnsJson(section.blockJson, source.data)
    else if (source.block === 'hero') validateHeroJson(section.blockJson, source.data)
  }
}

function readFactsValues (item, labels) {
  fields(item, ['type', 'entries'], [], 'Facts content')
  array(item.entries, 'Facts entries', Object.keys(labels).length)
  const entries = Object.values(labels).map((label, index) => {
    fields(item.entries[index], ['label', 'value'], [], 'Fact entry')
    return { label, value: item.entries[index].value }
  })
  facts(item, entries)
  return Object.fromEntries(Object.keys(labels).map((field, index) => [field, entries[index].value]))
}

/** Validates a standalone Phase 8 snapshot without requiring Phase 7 data or repopulating content. */
function validatePopulatedBlocks (output) {
  envelope(output, 'Populated EDS JSON')
  for (const section of output.sections) {
    requireJson(['ready', 'empty', 'blocked'].includes(section.status), 'Invalid populated section status.')
    const blocked = section.status === 'blocked'
    fields(section, ['block', 'status', ...(blocked ? ['reason'] : ['blockJson'])],
      section.status === 'empty' ? ['reason'] : [], 'Populated section')
    requireJson(section.block !== PERSONALIZED_HERO || section.status === 'ready', 'The mandatory Hero cannot be omitted.')
    if (section.block === COURSE_OUTLINE) {
      requireJson(section.status === 'ready' ||
        (section.status === 'blocked' && section.reason === 'curriculum_source_unavailable'),
      'Outline requires a preview or explicit absent-source omission.')
      if (section.status === 'ready') learningCheck(() => readCourseOutlineJson(section.blockJson))
      continue
    }
    if (section.status !== 'ready') reason(section.reason)
    if (blocked) continue
    if (section.status === 'empty') {
      if (LEARNING_BLOCKS.includes(section.block)) {
        requireJson(section.reason === EMPTY_REASONS[section.block], 'Incorrect empty learning-block reason.')
        fields(section.blockJson, ['rows'])
        array(section.blockJson.rows, 'Empty learning rows', 0)
        continue
      }
      requireJson(section.block === 'cards' && section.reason === 'no_learner_activity',
        'Only Cards has a valid empty populated representation.')
      validateCardsJson(section.blockJson, { items: [] }, true)
      continue
    }
    const json = section.blockJson
    if (COLLECTION_BLOCKS.includes(section.block)) {
      learningCheck(() => readCollectionJson(section.block, json))
    } else if (section.block === SUGGESTED_COHORTS) {
      learningCheck(() => readSuggestedCohortsJson(json))
    } else if (LEARNING_BLOCKS.includes(section.block) || section.block === PERSONALIZED_HERO) {
      learningCheck(() => readLearningJson(section.block, json))
    } else if (section.block === 'cards') {
      fields(json, ['rows'], [], 'Cards blockJson')
      array(json.rows, 'Cards rows')
      requireJson(json.rows.length > 0, 'Ready Cards must have at least one row.')
      const items = json.rows.map(row => {
        const contents = content(cells(row, 1)[0])
        requireJson(contents.length === 2 || contents.length === 3, 'A Cards body requires a heading, optional paragraph and facts.')
        fields(contents[0], ['type', 'level', 'text'], [], 'Cards heading')
        const item = { ...readFactsValues(contents[contents.length - 1], CARD_LABELS), title: contents[0].text }
        if (contents.length === 3) {
          fields(contents[1], ['type', 'text'], [], 'Cards paragraph')
          item.description = contents[1].text
        }
        return item
      })
      validateCardsData({ items })
      validateCardsJson(json, { items }, false)
    } else if (section.block === 'columns') {
      fields(json, ['rows'], [], 'Columns blockJson')
      array(json.rows, 'Columns rows', 1)
      const rowCells = cells(json.rows[0], 3)
      const data = Object.fromEntries(SUMMARY_GROUPS.map(({ field }, index) =>
        [field, readFactsValues(content(rowCells[index], 2)[1], SUMMARY_LABELS)]))
      validateColumnsData(data)
      validateColumnsJson(json, data)
    } else if (section.block === 'hero') {
      fields(json, ['text'], [], 'Hero blockJson')
      array(json.text, 'Hero rich-text content', 2)
      fields(json.text[0], ['type', 'level', 'text'], [], 'Hero heading')
      fields(json.text[1], ['type', 'entries'], [], 'Hero facts')
      array(json.text[1].entries, 'Hero facts entries')
      requireJson(json.text[1].entries.length === 2 || json.text[1].entries.length === 3,
        'Hero facts require persona, interests and optional simulated skills.')
      const labels = { personaId: 'Persona', interests: 'Interests' }
      if (json.text[1].entries.length === 3) labels.simulatedSkills = 'Simulated skills'
      const data = { ...readFactsValues(json.text[1], labels), jobRole: json.text[0].text }
      validateHeroData(data)
      validateHeroJson(json, data)
    } else throw new EdsBlockJsonError('No standalone populated JSON contract exists for this eligible block.')
  }
}

module.exports = { validateBlockData, validatePopulatedEdsJson, validatePopulatedBlocks, EdsBlockJsonError }
