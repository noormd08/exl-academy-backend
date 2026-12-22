/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const { isDeepStrictEqual } = require('node:util')
const { validateLearnerContext } = require('../eds-block-orchestrator/validation')
const { enrollmentKey, deriveProgramProgress } = require('../mock-learner-activity/validation')

const SOURCE = 'synthetic-demo'
const NOTICE = 'Fictional program-instance curricula and per-level activity examples; not ALM curricula, real cohorts or new learner enrollments.'
const COMPLETION_FROM_ENROLLMENT = Object.freeze({
  ENROLLED: 'NOT_STARTED', STARTED: 'IN_PROGRESS', COMPLETED: 'COMPLETED'
})

class CurriculumValidationError extends Error {
  constructor (code, message) {
    super(message)
    this.name = 'CurriculumValidationError'
    this.code = code
  }
}

function requireCurriculum (condition, message, code = 'CURRICULUM_DATA_INVALID') {
  if (!condition) throw new CurriculumValidationError(code, message)
}

function fields (value, required, optional = []) {
  requireCurriculum(value !== null && typeof value === 'object' && !Array.isArray(value),
    'Curriculum records must be objects.')
  const allowed = new Set([...required, ...optional])
  requireCurriculum(required.every(key => Object.hasOwn(value, key)) &&
    Reflect.ownKeys(value).every(key => typeof key === 'string' && allowed.has(key) &&
      Object.hasOwn(Object.getOwnPropertyDescriptor(value, key), 'value')),
  'Curriculum records contain missing, unknown or non-data fields.')
}

function array (value) {
  requireCurriculum(Array.isArray(value) && Reflect.ownKeys(value).length === value.length + 1 &&
    Array.from({ length: value.length }, (_, index) => Object.getOwnPropertyDescriptor(value, index))
      .every(descriptor => descriptor && Object.hasOwn(descriptor, 'value')),
  'Curriculum collections must be dense data arrays.')
}

function text (value) {
  requireCurriculum(typeof value === 'string' && value.trim().length > 0 && value.length <= 2000 &&
    !/[<>]|https?:\/\/|(?:javascript|data):|access_token|cp_oauth_jwt|bearer\s/i.test(value),
  'Curriculum text must be supplied plain text without URLs or credential markers.')
}

function identity (value, prefix) {
  requireCurriculum(typeof value === 'string' && value.length <= 200 &&
    /^[A-Za-z0-9:_-]+$/.test(value) && value.startsWith(prefix) && value.length > prefix.length,
  'Invalid stable synthetic curriculum identity.')
}

function learnerId (value) {
  requireCurriculum(typeof value === 'string' && /^DEMO_USER_(?:[0-9]{3}|01[1-4]_1)$/.test(value),
    'Invalid synthetic learner reference.')
}

function learningObject (kind, loId) {
  requireCurriculum(['course', 'learningProgram'].includes(kind) && typeof loId === 'string' &&
    /^(course|learningProgram):[A-Za-z0-9_-]+$/.test(loId) && loId.startsWith(`${kind}:`),
  'Learning-object reference kind and exact ID prefix must agree.')
}

function suppliedDate (value) {
  if (value === null) return
  requireCurriculum(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value),
    'Curriculum snapshot date must be an explicit canonical UTC timestamp or null.')
  const parsed = new Date(value)
  requireCurriculum(Number.isFinite(parsed.getTime()) && parsed.toISOString() === value,
    'Curriculum snapshot date must be a valid calendar timestamp.')
}

function validateStatusProgress (status, progressPercent) {
  requireCurriculum(status === null || ['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED'].includes(status),
    'Unsupported curriculum completion status.')
  requireCurriculum(progressPercent === null ||
    (typeof progressPercent === 'number' && Number.isFinite(progressPercent) &&
      progressPercent >= 0 && progressPercent <= 100),
  'Curriculum progress must be an explicit finite percentage or null.')
  if (progressPercent !== null) {
    requireCurriculum((status !== 'NOT_STARTED' || progressPercent === 0) &&
      (status !== 'IN_PROGRESS' || (progressPercent > 0 && progressPercent < 100)) &&
      (status !== 'COMPLETED' || progressPercent === 100),
    'Curriculum completion status contradicts its supplied percentage.')
  }
  return { status, progressPercent }
}

function ordered (records) {
  array(records)
  const positions = new Set()
  let previous = -1
  for (const record of records) {
    requireCurriculum(record !== null && typeof record === 'object' &&
      Object.hasOwn(Object.getOwnPropertyDescriptor(record, 'order') || {}, 'value') &&
      Number.isSafeInteger(record.order) && record.order >= 0,
    'Curriculum order must be an explicit non-negative safe integer.')
    requireCurriculum(!positions.has(record.order), 'Duplicate curriculum order within one parent.')
    requireCurriculum(record.order > previous, 'Curriculum arrays must preserve increasing explicit source order.')
    positions.add(record.order)
    previous = record.order
  }
}

function instanceRecord (instance) {
  fields(instance, [
    'id', 'kind', 'learnerId', 'enrollmentId', 'learningProgramId', 'curriculumId',
    'state', 'progressPercent', 'progressBasis', 'source'
  ])
  identity(instance.id, 'programInstance:synthetic:')
  identity(instance.curriculumId, 'curriculum:synthetic:')
  learnerId(instance.learnerId)
  learningObject('learningProgram', instance.learningProgramId)
  requireCurriculum(instance.kind === 'synthetic-program-instance' && instance.source === SOURCE,
    'Program instances must explicitly identify their synthetic kind and source.')
  requireCurriculum(instance.enrollmentId === enrollmentKey(instance.learnerId, instance.learningProgramId),
    'Enrollment identity must equal the existing canonical learner/program key.')
  requireCurriculum(typeof instance.state === 'string' && Object.hasOwn(COMPLETION_FROM_ENROLLMENT, instance.state) &&
    typeof instance.progressPercent === 'number',
  'Program-instance state and progress must be explicit enrollment snapshot values.')
  validateStatusProgress(COMPLETION_FROM_ENROLLMENT[instance.state], instance.progressPercent)
  requireCurriculum(['recorded-legacy', 'course-progress-mean-v1'].includes(instance.progressBasis),
    'Program progress basis must identify its existing source policy.')
}

function completionRecord (record) {
  text(record.title)
  requireCurriculum(record.source === SOURCE, 'Every curriculum level must be explicitly synthetic.')
  validateStatusProgress(record.status, record.progressPercent)
  if (Object.hasOwn(record, 'description') && record.description !== null) text(record.description)
}

function checkDataset (dataset) {
  fields(dataset, ['schemaVersion', 'demoOnly', 'source', 'id', 'notice', 'asOf', 'learnerIds', 'programInstances', 'curricula'])
  requireCurriculum(dataset.schemaVersion === 1 && dataset.demoOnly === true && dataset.source === SOURCE &&
    dataset.notice === NOTICE, 'Curriculum dataset requires version-1 synthetic provenance.')
  identity(dataset.id, 'curriculumDataset:synthetic:')
  suppliedDate(dataset.asOf)
  array(dataset.learnerIds)
  requireCurriculum(dataset.learnerIds.length > 0, 'Curriculum dataset must declare its existing learner-reference scope.')
  dataset.learnerIds.forEach(learnerId)
  requireCurriculum(new Set(dataset.learnerIds).size === dataset.learnerIds.length, 'Duplicate dataset learner reference.')
  array(dataset.programInstances)
  array(dataset.curricula)
  const ids = new Set()
  const addId = id => {
    requireCurriculum(!ids.has(id), 'Duplicate curriculum record ID.')
    ids.add(id)
  }
  const instances = new Map()
  for (const instance of dataset.programInstances) {
    instanceRecord(instance)
    requireCurriculum(dataset.learnerIds.includes(instance.learnerId), 'Program instance references an undeclared learner.')
    addId(instance.id)
    instances.set(instance.id, instance)
  }
  const curricula = new Map()
  for (const curriculum of dataset.curricula) {
    fields(curriculum, ['id', 'programInstanceId', 'title', 'source', 'sections'])
    identity(curriculum.id, 'curriculum:synthetic:')
    identity(curriculum.programInstanceId, 'programInstance:synthetic:')
    text(curriculum.title)
    requireCurriculum(curriculum.source === SOURCE, 'Curriculum must be explicitly synthetic.')
    addId(curriculum.id)
    const instance = instances.get(curriculum.programInstanceId)
    requireCurriculum(instance && instance.curriculumId === curriculum.id,
      'Curriculum must resolve to its exact parent program instance.')
    curricula.set(curriculum.id, curriculum)
    ordered(curriculum.sections)
    const references = new Set()
    for (const section of curriculum.sections) {
      fields(section, ['id', 'curriculumId', 'order', 'title', 'status', 'progressPercent', 'source', 'lessons'], ['description'])
      identity(section.id, 'section:synthetic:')
      requireCurriculum(section.curriculumId === curriculum.id, 'Section must resolve to its exact parent curriculum.')
      addId(section.id)
      completionRecord(section)
      if (section.lessons === null) continue
      ordered(section.lessons)
      for (const item of section.lessons) {
        fields(item, ['id', 'sectionId', 'order', 'kind', 'title', 'status', 'progressPercent', 'source'],
          ['description', 'durationMinutes', 'learningObject', 'access'])
        identity(item.id, 'item:synthetic:')
        requireCurriculum(item.sectionId === section.id, 'Item must resolve to its exact parent section.')
        requireCurriculum(['course', 'module', 'lesson', 'activity'].includes(item.kind), 'Unsupported curriculum item kind.')
        addId(item.id)
        completionRecord(item)
        if (Object.hasOwn(item, 'durationMinutes') && item.durationMinutes !== null) {
          requireCurriculum(Number.isSafeInteger(item.durationMinutes) && item.durationMinutes > 0,
            'Supplied item duration must be positive integer minutes or null.')
        }
        if (Object.hasOwn(item, 'access')) {
          requireCurriculum(item.access === null || ['AVAILABLE', 'LOCKED', 'NOT_AVAILABLE'].includes(item.access),
            'Unsupported curriculum access status; access is separate from completion.')
        }
        const ref = item.learningObject
        if (ref !== undefined && ref !== null) {
          fields(ref, ['kind', 'loId', 'relation'])
          learningObject(ref.kind, ref.loId)
          requireCurriculum(['identity', 'container', 'related'].includes(ref.relation), 'Unsupported learning-object association.')
          requireCurriculum(ref.relation !== 'identity' || (item.kind === 'course' && ref.kind === 'course'),
            'Only a whole-course item may claim learning-object identity.')
          requireCurriculum(!references.has(ref.loId), 'Duplicate learning-object reference within one curriculum.')
          references.add(ref.loId)
        }
        requireCurriculum(item.kind !== 'course' || (ref && ref.kind === 'course' && ref.relation === 'identity'),
          'Whole-course items require an explicit course identity reference.')
      }
    }
  }
  for (const instance of instances.values()) {
    requireCurriculum(curricula.get(instance.curriculumId)?.programInstanceId === instance.id,
      'Program instance must resolve to its exact curriculum.')
  }
}

function validateCurriculumDataset (dataset) {
  checkDataset(dataset)
  return structuredClone(dataset)
}

function catalogRecord (catalog, kind, loId) {
  learningObject(kind, loId)
  requireCurriculum(catalog && Array.isArray(catalog.courses) && Array.isArray(catalog.learningPrograms),
    'An explicit catalog is required to resolve curriculum references.')
  const matches = [
    ...catalog.courses.filter(item => item?.id === loId).map(item => ({ kind: 'course', item })),
    ...catalog.learningPrograms.filter(item => item?.id === loId).map(item => ({ kind: 'learningProgram', item }))
  ]
  requireCurriculum(matches.length === 1 && matches[0].kind === kind &&
    matches[0].item.typeLabel === (kind === 'course' ? 'Course' : 'Learning program'),
  'Explicit learning-object reference must resolve exactly once with the correct catalog kind.')
  return matches[0].item
}

function identityMetadata (item, record) {
  requireCurriculum(item.title === record.title &&
    (item.description === undefined || item.description === null || item.description === record.description) &&
    (item.durationMinutes === undefined || item.durationMinutes === null || item.durationMinutes === record.durationMinutes),
  'Whole-course identity must preserve the actual catalog title and supplied metadata.')
}

function validateCurriculumCatalogReferences (dataset, catalog) {
  checkDataset(dataset)
  const references = []
  for (const instance of dataset.programInstances) {
    catalogRecord(catalog, 'learningProgram', instance.learningProgramId)
    references.push({ kind: 'learningProgram', loId: instance.learningProgramId })
  }
  for (const curriculum of dataset.curricula) {
    for (const section of curriculum.sections) {
      for (const item of section.lessons || []) {
        const ref = item.learningObject
        if (!ref) continue
        const record = catalogRecord(catalog, ref.kind, ref.loId)
        if (ref.relation === 'identity') identityMetadata(item, record)
        references.push({ kind: ref.kind, loId: ref.loId })
      }
    }
  }
  return references
}

function resolveProgramEnrollment (context, enrollment) {
  const program = catalogRecord(context.catalog, 'learningProgram', enrollment.loId)
  if (context.learning === undefined) return { program, reason: 'program_evidence_unavailable' }
  const learning = context.learning
  requireCurriculum(learning && learning.schemaVersion === 2 && learning.demoOnly === true &&
    learning.source === SOURCE, 'Program evidence must identify the existing synthetic activity source.')
  array(learning.programs)
  requireCurriculum(learning.programs.every(evidence => context.activity.enrollments.some(item =>
    item.type === 'learningProgram' && item.loId === evidence?.loId)), 'Program evidence must reference an actual selected enrollment.')
  requireCurriculum(new Set(learning.programs.map(item => item.loId)).size === learning.programs.length,
    'Program evidence cannot duplicate an enrollment identity.')
  const matches = learning.programs.filter(item => item.loId === enrollment.loId)
  requireCurriculum(matches.length === 1, 'Selected program enrollment requires exactly one evidence record.')
  const evidence = matches[0]
  fields(evidence, ['loId', 'progressBasis', 'courseIds', 'requiredCourseCount', 'completedCourseCount'])
  if (evidence.courseIds === null) {
    requireCurriculum(evidence.progressBasis === 'recorded-legacy' && evidence.requiredCourseCount === null &&
      evidence.completedCourseCount === null, 'Unavailable legacy membership must preserve its null counts and source basis.')
    return { program, evidence, reason: 'program_membership_unavailable' }
  }
  array(evidence.courseIds)
  requireCurriculum(evidence.courseIds.length > 0 && new Set(evidence.courseIds).size === evidence.courseIds.length &&
    Array.isArray(program.courseIds) && isDeepStrictEqual(structuredClone(evidence.courseIds), structuredClone(program.courseIds)),
  'Program membership must preserve the exact existing catalog course order.')
  evidence.courseIds.forEach(id => catalogRecord(context.catalog, 'course', id))
  const records = new Map(context.activity.enrollments.map(item => [enrollmentKey(context.learner.id, item.loId), item]))
  if (evidence.courseIds.some(id => !records.has(enrollmentKey(context.learner.id, id)))) {
    return { program, evidence, reason: 'program_member_activity_unavailable' }
  }
  const derived = deriveProgramProgress(evidence.courseIds, records, context.learner.id)
  requireCurriculum(enrollment.state === derived.state && enrollment.progressPercent === derived.progressPercent &&
    evidence.progressBasis === 'course-progress-mean-v1' && evidence.requiredCourseCount === evidence.courseIds.length &&
    evidence.completedCourseCount === evidence.courseIds.filter(id =>
      records.get(enrollmentKey(context.learner.id, id)).state === 'COMPLETED').length,
  'Program snapshot must agree with its existing validated member-progress policy.')
  return { program, evidence, reason: null }
}

function validateInstanceEnrollment (instance, context) {
  instanceRecord(instance)
  validateLearnerContext(context)
  requireCurriculum(instance.learnerId === context.learner.id, 'Program instance cannot bind another learner.')
  const enrollment = context.activity.enrollments.find(item =>
    item.type === 'learningProgram' && enrollmentKey(context.learner.id, item.loId) === instance.enrollmentId)
  requireCurriculum(enrollment && enrollment.loId === instance.learningProgramId,
    'Program instance must bind the exact existing learner/program enrollment.')
  const resolved = resolveProgramEnrollment(context, enrollment)
  requireCurriculum(!resolved.reason, 'An instance cannot manufacture unavailable program membership.')
  requireCurriculum(instance.state === enrollment.state && instance.progressPercent === enrollment.progressPercent &&
    instance.progressBasis === resolved.evidence.progressBasis,
  'Program-instance state/progress must preserve its exact existing enrollment snapshot.')
  return enrollment
}

function validateCurriculumRelationships ({ dataset, learnerContexts }) {
  const validated = validateCurriculumDataset(dataset)
  array(learnerContexts)
  const contexts = new Map()
  for (const context of learnerContexts) {
    validateLearnerContext(context)
    requireCurriculum(!contexts.has(context.learner.id), 'Duplicate learner reference context.')
    contexts.set(context.learner.id, context)
  }
  requireCurriculum(validated.learnerIds.every(id => contexts.has(id)),
    'Every declared learner must resolve to an existing validated reference context.')
  for (const instance of validated.programInstances) {
    const context = contexts.get(instance.learnerId)
    validateInstanceEnrollment(instance, context)
    requireCurriculum(validated.asOf === null || validated.asOf === context.learning.asOf,
      'Curriculum snapshot date must match the explicitly supplied activity snapshot.')
    const curriculum = validated.curricula.find(item => item.id === instance.curriculumId)
    for (const section of curriculum.sections) {
      for (const item of section.lessons || []) {
        const ref = item.learningObject
        if (!ref) continue
        const record = catalogRecord(context.catalog, ref.kind, ref.loId)
        if (ref.relation !== 'identity') continue
        identityMetadata(item, record)
        const enrollment = context.activity.enrollments.find(value => value.type === 'course' && value.loId === ref.loId)
        requireCurriculum(enrollment &&
          item.status === COMPLETION_FROM_ENROLLMENT[enrollment.state] &&
          (item.progressPercent === null || item.progressPercent === enrollment.progressPercent),
        'Whole-course identity requires its own matching learner activity, not parent progress.')
      }
    }
  }
  return validated
}

module.exports = {
  CurriculumValidationError, requireCurriculum, fields, SOURCE, NOTICE, COMPLETION_FROM_ENROLLMENT,
  validateStatusProgress, validateCurriculumDataset, validateCurriculumCatalogReferences,
  validateInstanceEnrollment, validateCurriculumRelationships, resolveProgramEnrollment
}
