/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const { isDeepStrictEqual } = require('node:util')
const { validateLearnerContext } = require('../eds-block-orchestrator/validation')
const { enrollmentKey } = require('../mock-learner-activity/validation')
const {
  requireCurriculum, fields, SOURCE, COMPLETION_FROM_ENROLLMENT,
  validateCurriculumRelationships, resolveProgramEnrollment
} = require('./validation')

const LABELS = Object.freeze({
  NOT_STARTED: 'Not started', IN_PROGRESS: 'In progress', COMPLETED: 'Completed'
})
const ACCESS_LABELS = Object.freeze({
  AVAILABLE: 'Available', LOCKED: 'Locked', NOT_AVAILABLE: 'Not available'
})

function completion (record) {
  return {
    status: record.status,
    sourceStatus: record.status,
    statusLabel: record.status === null ? null : LABELS[record.status],
    progressPercent: record.progressPercent,
    progressEvidence: {
      basis: record.progressPercent === null ? 'unavailable' : 'supplied',
      sourceRecordId: record.progressPercent === null ? null : record.id,
      ruleId: null,
      unknownReason: record.progressPercent === null ? 'source_null' : null
    }
  }
}

function itemData (item) {
  const access = item.access ?? null
  return {
    id: item.id,
    sectionId: item.sectionId,
    order: item.order,
    kind: item.kind,
    loId: item.learningObject?.loId ?? null,
    loRelation: item.learningObject?.relation ?? null,
    title: item.title,
    description: item.description ?? null,
    ...completion(item),
    durationMinutes: item.durationMinutes ?? null,
    access,
    sourceAccess: access,
    accessLabel: access === null ? null : ACCESS_LABELS[access],
    action: null
  }
}

function sectionData (section) {
  return {
    id: section.id,
    curriculumId: section.curriculumId,
    order: section.order,
    title: section.title,
    description: section.description ?? null,
    ...completion(section),
    lessons: section.lessons === null ? null : section.lessons.map(itemData)
  }
}

function selectedContext (enrollment, resolved, instanceId) {
  const basis = resolved.evidence?.progressBasis === 'course-progress-mean-v1' ? 'approved-derived' : 'supplied'
  return {
    id: enrollment.loId,
    kind: 'learningProgram',
    loId: enrollment.loId,
    instanceId,
    title: resolved.program.title,
    status: COMPLETION_FROM_ENROLLMENT[enrollment.state],
    sourceStatus: enrollment.state,
    statusLabel: LABELS[COMPLETION_FROM_ENROLLMENT[enrollment.state]],
    progressPercent: enrollment.progressPercent,
    progressEvidence: {
      basis,
      sourceRecordId: enrollmentKey(enrollment.learnerId, enrollment.loId),
      ruleId: basis === 'approved-derived' ? 'course-progress-mean-v1' : null,
      unknownReason: null
    },
    startDate: null,
    endDate: null,
    action: null
  }
}

/** Explicit global reference contexts make every binding verifiable without hidden I/O or validation caches. */
function projectLearnerCurriculum (input) {
  fields(input, ['learnerContext', 'dataset', 'learnerContexts'], ['selection'])
  const { learnerContext, learnerContexts, selection } = input
  const dataset = validateCurriculumRelationships({ dataset: input.dataset, learnerContexts })
  validateLearnerContext(learnerContext)
  requireCurriculum(dataset.learnerIds.includes(learnerContext.learner.id),
    'Unknown learner in the synthetic curriculum source.', 'CURRICULUM_CONTEXT_INVALID')
  const reference = learnerContexts.find(context => context.learner.id === learnerContext.learner.id)
  requireCurriculum(isDeepStrictEqual(structuredClone(reference), structuredClone(learnerContext)),
    'Selected context must match its supplied validated reference context.', 'CURRICULUM_CONTEXT_INVALID')
  const output = {
    schemaVersion: 1,
    source: SOURCE,
    demoOnly: true,
    status: 'unavailable',
    reason: null,
    message: null,
    heading: 'My Course Outline',
    provenance: { sourceVersion: dataset.schemaVersion, sourceRecordId: dataset.id, asOf: dataset.asOf },
    context: null,
    binding: null,
    curriculum: null
  }
  const enrollments = learnerContext.activity.enrollments.filter(item => item.type === 'learningProgram')
  let enrollment
  let selectedInstance
  if (selection !== undefined) {
    fields(selection, [], ['instanceId', 'enrollmentId'])
    requireCurriculum(Object.keys(selection).length === 1 &&
      Object.values(selection).every(value => typeof value === 'string' && value.length > 0),
    'Selection requires exactly one explicit instance or canonical enrollment identity.', 'CURRICULUM_SELECTION_INVALID')
    if (Object.hasOwn(selection, 'instanceId')) {
      selectedInstance = dataset.programInstances.find(item => item.id === selection.instanceId)
      requireCurriculum(selectedInstance?.learnerId === learnerContext.learner.id,
        'Selected instance must belong to the requested learner.', 'CURRICULUM_SELECTION_INVALID')
      enrollment = enrollments.find(item => enrollmentKey(item.learnerId, item.loId) === selectedInstance.enrollmentId)
    } else {
      enrollment = enrollments.find(item => enrollmentKey(item.learnerId, item.loId) === selection.enrollmentId)
    }
    requireCurriculum(enrollment, 'Selected enrollment must belong to the requested learner.', 'CURRICULUM_SELECTION_INVALID')
  } else if (!enrollments.length) {
    return { ...output, status: 'empty', reason: 'no_program_enrollment', message: 'No learning-program enrollment exists for this synthetic learner.' }
  } else if (enrollments.length > 1) {
    return { ...output, reason: 'program_instance_selection_required', message: 'An exact enrolled program instance must be selected.' }
  } else {
    enrollment = enrollments[0]
  }
  const resolved = resolveProgramEnrollment(learnerContext, enrollment)
  output.context = selectedContext(enrollment, resolved, selectedInstance?.id ?? null)
  output.binding = {
    learnerId: learnerContext.learner.id,
    enrollmentId: enrollmentKey(learnerContext.learner.id, enrollment.loId),
    membershipId: null,
    contextId: enrollment.loId,
    instanceId: selectedInstance?.id ?? null
  }
  if (resolved.reason) return { ...output, reason: resolved.reason, message: 'Required program membership or activity evidence is unavailable.' }
  const instances = selectedInstance ? [selectedInstance] : dataset.programInstances.filter(item =>
    item.learnerId === learnerContext.learner.id && item.enrollmentId === output.binding.enrollmentId)
  if (!instances.length) {
    return { ...output, reason: 'curriculum_assignment_unavailable', message: 'No synthetic curriculum instance is assigned to this enrollment.' }
  }
  if (instances.length > 1) {
    return { ...output, context: null, binding: null, reason: 'program_instance_selection_required', message: 'An exact enrolled program instance must be selected.' }
  }
  const instance = instances[0]
  const curriculum = dataset.curricula.find(item => item.id === instance.curriculumId)
  output.context.instanceId = instance.id
  output.binding.instanceId = instance.id
  output.curriculum = {
    id: curriculum.id,
    title: curriculum.title,
    contextId: enrollment.loId,
    instanceId: instance.id,
    sections: curriculum.sections.map(sectionData)
  }
  return {
    ...output,
    status: curriculum.sections.length ? 'ready' : 'empty',
    reason: curriculum.sections.length ? null : 'no_curriculum_sections',
    message: curriculum.sections.length ? null : 'No sections are assigned in this synthetic curriculum.'
  }
}

module.exports = { projectLearnerCurriculum }
