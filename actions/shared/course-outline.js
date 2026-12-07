/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const { fields, array, check, text, numeric, date, reference, action } = require('./learning-blocks')

const COURSE_OUTLINE = 'cohort-course-outline'
const META_FACTS = Object.freeze({
  schemaVersion: 'Outline schema version', source: 'Source', demoOnly: 'Demo only',
  status: 'Outline status', reason: 'Outline reason'
})
const PROVENANCE_FACTS = Object.freeze({
  sourceVersion: 'Source version', sourceRecordId: 'Snapshot ID', asOf: 'Snapshot date'
})
const CONTEXT_FACTS = Object.freeze({
  id: 'Context ID', kind: 'Context kind', loId: 'Learning object ID', instanceId: 'Instance ID',
  title: 'Context title', startDate: 'Start date', endDate: 'End date'
})
const BINDING_FACTS = Object.freeze({
  learnerId: 'Learner ID', enrollmentId: 'Enrollment ID', membershipId: 'Membership ID',
  contextId: 'Binding context ID', instanceId: 'Binding instance ID'
})
const CURRICULUM_FACTS = Object.freeze({
  id: 'Curriculum ID', contextId: 'Curriculum context ID', instanceId: 'Curriculum instance ID',
  title: 'Curriculum title'
})
const COMMON_FACTS = Object.freeze({
  status: 'State', sourceStatus: 'Source state', statusLabel: 'State label', progressPercent: 'Progress (%)'
})
const EVIDENCE_FACTS = Object.freeze({
  basis: 'Progress basis', sourceRecordId: 'Progress source ID', ruleId: 'Progress rule ID', unknownReason: 'Progress unknown reason'
})
const SECTION_FACTS = Object.freeze({
  id: 'Section ID', curriculumId: 'Parent curriculum ID', order: 'Order'
})
const ITEM_FACTS = Object.freeze({
  id: 'Item ID', sectionId: 'Parent section ID', order: 'Order', kind: 'Item kind',
  loId: 'Learning object ID', loRelation: 'Learning object relation', durationMinutes: 'Duration (minutes)',
  access: 'Access', sourceAccess: 'Source access', accessLabel: 'Access label'
})
const COMMON_KEYS = [...Object.keys(COMMON_FACTS), 'progressEvidence']
const LABELS = Object.freeze({ NOT_STARTED: 'Not started', IN_PROGRESS: 'In progress', COMPLETED: 'Completed' })
const ACCESS_LABELS = Object.freeze({ AVAILABLE: 'Available', LOCKED: 'Locked', NOT_AVAILABLE: 'Not available' })
const UNAVAILABLE_REASONS = [
  'program_instance_selection_required', 'program_membership_unavailable', 'program_evidence_unavailable',
  'program_member_activity_unavailable', 'curriculum_assignment_unavailable'
]

function suppliedText (value, nullable = false) {
  if (nullable && value === null) return
  text(value)
  check(value.length <= 2000 && !/https?:\/\/|access_token|cp_oauth_jwt|bearer\s/i.test(value),
    'Outline text must be bounded supplied text without URLs or credential markers.')
}

function identity (value, prefix) {
  check(typeof value === 'string' && value.length <= 200 && /^[A-Za-z0-9:_-]+$/.test(value) &&
    value.startsWith(prefix) && value.length > prefix.length, 'Invalid stable outline identity.')
}

function optionalDate (value) {
  if (value !== null) date(value)
}

function outlineAction (value) {
  if (value === null) return
  action(value)
  check(value.href.startsWith('/') && !value.href.includes('#'),
    'Outline navigation requires an approved root-relative destination, not a fragment.')
  const keys = [...new URL(value.href, 'https://outline.invalid').searchParams.keys()]
  check(keys.every(key => !/^(?:access_token|refresh_token|id_token|token|password|client_secret|api[_-]?key|cp_oauth_jwt|authorization)$/i.test(key)),
    'Outline navigation cannot contain credential-bearing query parameters.')
}

function common (record, sourceId, program = false) {
  const { validateStatusProgress, CurriculumValidationError, COMPLETION_FROM_ENROLLMENT } = require('../mock-curriculum/validation')
  try {
    validateStatusProgress(record.status, record.progressPercent)
  } catch (error) {
    if (!(error instanceof CurriculumValidationError)) throw error
    check(false, error.message)
  }
  suppliedText(record.sourceStatus, true)
  suppliedText(record.statusLabel, true)
  check(record.statusLabel === (record.status === null ? null : LABELS[record.status]),
    'Outline status labels must preserve their approved mapping.')
  check(program
    ? record.sourceStatus === null ? record.status === null
      : Object.hasOwn(COMPLETION_FROM_ENROLLMENT, record.sourceStatus) && COMPLETION_FROM_ENROLLMENT[record.sourceStatus] === record.status
    : record.sourceStatus === record.status, 'Outline source status must agree with its own completion mapping.')
  const evidence = record.progressEvidence
  fields(evidence, Object.keys(EVIDENCE_FACTS))
  if (record.progressPercent === null) {
    check(evidence.basis === 'unavailable' && evidence.sourceRecordId === null && evidence.ruleId === null &&
      ['not_supplied', 'source_null', 'not_supported', 'no_completion_evidence'].includes(evidence.unknownReason),
    'Unknown outline progress requires explicit unavailable evidence.')
  } else {
    check(evidence.sourceRecordId === sourceId && evidence.unknownReason === null &&
      ((evidence.basis === 'supplied' && evidence.ruleId === null) ||
        (program && evidence.basis === 'approved-derived' && evidence.ruleId === 'course-progress-mean-v1')),
    'Outline numeric progress must retain its own source and approved basis.')
  }
}

/** Standalone logical validation; source-aware handler validation separately compares the Phase 27 projection. */
function validateCourseOutlineData (data) {
  fields(data, ['schemaVersion', 'source', 'demoOnly', 'status', 'reason', 'message', 'heading', 'provenance', 'context', 'binding', 'curriculum'])
  check(data.schemaVersion === 1 && data.source === 'synthetic-demo' && data.demoOnly === true,
    'Outline requires explicit version-1 synthetic metadata.')
  suppliedText(data.heading)
  check(['ready', 'empty', 'unavailable'].includes(data.status), 'Outline loading/invalid data cannot be rendered.')
  check(data.status === 'ready' ? data.reason === null && data.message === null
    : typeof data.reason === 'string' && /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/.test(data.reason),
  'Outline state requires its exact reason and message policy.')
  if (data.status !== 'ready') suppliedText(data.message)
  if (data.status === 'unavailable') check(UNAVAILABLE_REASONS.includes(data.reason), 'Unknown unavailable outline reason.')
  if (data.status === 'empty') check(['no_program_enrollment', 'no_curriculum_sections'].includes(data.reason), 'Unknown empty outline reason.')
  fields(data.provenance, Object.keys(PROVENANCE_FACTS))
  check(data.provenance.sourceVersion === 1, 'Outline source version must match the synthetic dataset.')
  identity(data.provenance.sourceRecordId, 'curriculumDataset:synthetic:')
  optionalDate(data.provenance.asOf)
  check((data.context === null) === (data.binding === null), 'Outline context and enrollment binding must be supplied together.')
  if (data.context !== null) {
    const context = data.context
    const binding = data.binding
    fields(context, [...Object.keys(CONTEXT_FACTS), ...COMMON_KEYS, 'action'])
    fields(binding, Object.keys(BINDING_FACTS))
    reference(context.id, 'learningProgram')
    check(context.kind === 'learningProgram' && context.loId === context.id,
      'A program outline cannot invent a cohort identity.')
    suppliedText(context.title)
    check(typeof binding.learnerId === 'string' && /^DEMO_USER_[0-9]{3}$/.test(binding.learnerId) &&
      binding.enrollmentId === `${binding.learnerId}/${context.id}` && binding.membershipId === null &&
      binding.contextId === context.id && binding.instanceId === context.instanceId,
    'Outline enrollment must preserve its exact canonical learner/program/instance binding.')
    if (context.instanceId !== null) identity(context.instanceId, 'programInstance:synthetic:')
    optionalDate(context.startDate)
    optionalDate(context.endDate)
    check(context.startDate === null || context.endDate === null || Date.parse(context.startDate) <= Date.parse(context.endDate),
      'Outline schedule dates contradict their supplied interval.')
    outlineAction(context.action)
    common(context, binding.enrollmentId, true)
  }
  if (data.status === 'unavailable' || (data.status === 'empty' && data.reason === 'no_program_enrollment')) {
    check(data.curriculum === null, 'Unavailable or unassigned outlines cannot contain curriculum rows.')
    if (data.status === 'empty') check(data.context === null, 'No enrollment cannot produce a program context.')
    return data
  }
  check(data.context !== null && data.context.instanceId !== null, 'A curriculum requires its exact enrolled program instance.')
  const curriculum = data.curriculum
  fields(curriculum, [...Object.keys(CURRICULUM_FACTS), 'sections'])
  identity(curriculum.id, 'curriculum:synthetic:')
  suppliedText(curriculum.title)
  check(curriculum.contextId === data.context.id && curriculum.instanceId === data.context.instanceId,
    'Curriculum must preserve its parent context and instance.')
  array(curriculum.sections)
  check(data.status === 'ready' ? curriculum.sections.length > 0 : curriculum.sections.length === 0,
    'Outline state must describe its actual section cardinality.')
  const ids = new Set([curriculum.id])
  const references = new Set()
  function recordId (id, prefix) {
    identity(id, prefix)
    check(!ids.has(id), 'Duplicate outline source identity.')
    ids.add(id)
  }
  function order (records) {
    array(records)
    let previous = -1
    for (const record of records) {
      check(record !== null && typeof record === 'object' && !Array.isArray(record), 'Outline rows must be objects.')
      fields(record, Object.keys(record))
      numeric(record.order, { integer: true })
      check(record.order > previous, 'Outline sibling positions must be unique and source-ordered.')
      previous = record.order
    }
  }
  order(curriculum.sections)
  for (const section of curriculum.sections) {
    fields(section, [...Object.keys(SECTION_FACTS), 'title', 'description', ...COMMON_KEYS, 'lessons'])
    recordId(section.id, 'section:synthetic:')
    check(section.curriculumId === curriculum.id, 'Outline section has an incorrect curriculum parent.')
    suppliedText(section.title)
    suppliedText(section.description, true)
    common(section, section.id)
    if (section.lessons === null) continue
    order(section.lessons)
    for (const item of section.lessons) {
      fields(item, [...Object.keys(ITEM_FACTS), 'title', 'description', ...COMMON_KEYS, 'action'])
      recordId(item.id, 'item:synthetic:')
      check(item.sectionId === section.id, 'Outline item has an incorrect section parent.')
      check(['course', 'module', 'lesson', 'activity'].includes(item.kind), 'Unknown outline item kind.')
      suppliedText(item.title)
      suppliedText(item.description, true)
      common(item, item.id)
      check((item.loId === null) === (item.loRelation === null), 'An outline learning-object association must be explicit.')
      if (item.loId !== null) {
        reference(item.loId)
        check(['identity', 'container', 'related'].includes(item.loRelation) && !references.has(item.loId),
          'Unknown or duplicate outline learning-object association.')
        references.add(item.loId)
      }
      check(item.loRelation !== 'identity' || (item.kind === 'course' && item.loId.startsWith('course:')),
        'Only whole-course items can claim course identity.')
      check(item.kind !== 'course' || item.loRelation === 'identity', 'A course item requires explicit course identity.')
      if (item.durationMinutes !== null) numeric(item.durationMinutes, { min: 1, integer: true })
      check(item.access === null || Object.hasOwn(ACCESS_LABELS, item.access), 'Unknown outline access state.')
      check(item.sourceAccess === item.access && item.accessLabel === (item.access === null ? null : ACCESS_LABELS[item.access]),
        'Outline access facts must preserve their own source mapping.')
      outlineAction(item.action)
      check(item.action === null || !['LOCKED', 'NOT_AVAILABLE'].includes(item.access), 'Unavailable outline items cannot have actions.')
    }
  }
  return data
}

module.exports = {
  COURSE_OUTLINE, META_FACTS, PROVENANCE_FACTS, CONTEXT_FACTS, BINDING_FACTS, CURRICULUM_FACTS,
  COMMON_FACTS, EVIDENCE_FACTS, SECTION_FACTS, ITEM_FACTS, validateCourseOutlineData
}
