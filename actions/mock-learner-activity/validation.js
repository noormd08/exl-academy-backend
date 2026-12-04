/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const { validateFixtures, validateCatalogReferences } = require('../mock-learner-context/validation')

const BASELINE_HASHES = Object.freeze({
  learners: 'e65011cb1300f439cbfa8c5749f83a4ddad56b0be8da169416b7f261f566f575',
  activity: '49fb74f4cfd88be6aa4a5d5ced4b6a184a6177eee7e9f99539f850f79014dc1b',
  catalog: '490ff54060cb6c220caa4e9e4c2e2822fce016242ad4cbcbca542b280a4d2e84'
})
const AS_OF = '2026-11-30T23:59:59.000Z'
const SIMULATION_START = '2026-09-01T00:00:00.000Z'
const NOTICE = 'Fictional supplemental activity and timeline evidence; not real learner history, official assessments or external certificates.'
const DATE_FIELDS = Object.freeze(['dateEnrolled', 'dateStarted', 'dateCompleted', 'dateProgressUpdated'])
const EVENT_TYPES = Object.freeze([
  'PROGRAM_ENROLLED', 'COURSE_ENROLLED', 'COURSE_STARTED', 'COURSE_PROGRESS_UPDATED', 'COURSE_COMPLETED',
  'PROGRAM_STARTED', 'PROGRAM_PROGRESS_UPDATED', 'PROGRAM_COMPLETED', 'SESSION_COMPLETED',
  'GOAL_CREATED', 'GOAL_UPDATED', 'ASSESSMENT_RECORDED', 'ACHIEVEMENT_AWARDED'
])
const RUBRIC = Object.freeze({
  id: 'demo-practice-100-v1',
  minimum: 0,
  maximum: 100,
  notice: 'Fictional practice exercise only; not a standardized proficiency assessment or qualification.',
  bands: Object.freeze([
    Object.freeze({ minimum: 0, maximum: 39, label: 'Foundation practice' }),
    Object.freeze({ minimum: 40, maximum: 69, label: 'Developing practice' }),
    Object.freeze({ minimum: 70, maximum: 84, label: 'Applied practice' }),
    Object.freeze({ minimum: 85, maximum: 100, label: 'Advanced practice' })
  ])
})
const canonicalHash = value => createHash('sha256').update(`${JSON.stringify(value, null, 2)}\n`).digest('hex')
const enrollmentKey = (learnerId, loId) => `${learnerId}/${loId}`
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value)

function fields (value, required, optional = [], label = 'Activity record') {
  assert.ok(isRecord(value), `${label} must be an object`)
  const allowed = new Set([...required, ...optional])
  assert.ok(required.every(key => Object.hasOwn(value, key)) &&
    Reflect.ownKeys(value).every(key => typeof key === 'string' && allowed.has(key)), `${label} has missing or unexpected fields`)
}

function text (value, label) {
  assert.ok(typeof value === 'string' && value.trim(), `${label} must be non-empty text`)
  assert.ok(!/[<>]|https?:\/\/|(?:javascript|data):|access_token|cp_oauth_jwt|bearer\s/i.test(value),
    `${label} must not contain markup, external URLs or credential markers`)
}

function list (value, label, minimum = 0) {
  assert.ok(Array.isArray(value) && value.length >= minimum, `${label} must be an array`)
  assert.ok([...value].every((item, index) => Object.hasOwn(value, index)), `${label} must not be sparse`)
}

function references (value, label, minimum = 0) {
  list(value, label, minimum)
  for (const id of value) text(id, label)
  assert.equal(new Set(value).size, value.length, `${label} contains duplicates`)
}

function timestamp (value, label) {
  assert.ok(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value), `${label} must be a canonical UTC timestamp`)
  const time = Date.parse(value)
  assert.ok(Number.isFinite(time) && new Date(time).toISOString() === value, `${label} is not a valid date`)
  return time
}

function within (value, label) {
  const time = timestamp(value, label)
  assert.ok(time >= Date.parse(SIMULATION_START) && time <= Date.parse(AS_OF), `${label} is outside the fixed simulation window`)
  return time
}

function assessmentLevel (score) {
  assert.ok(Number.isInteger(score) && score >= 0 && score <= 100, 'Assessment score must be an integer from 0 to 100')
  return RUBRIC.bands.find(band => score >= band.minimum && score <= band.maximum).label
}

function deriveProgramProgress (courseIds, enrollments, learnerId) {
  assert.ok(Array.isArray(courseIds) && courseIds.length > 0, 'Derived program progress requires explicit course membership')
  const members = courseIds.map(id => {
    const enrollment = enrollments.get(enrollmentKey(learnerId, id))
    assert.ok(enrollment, `Program member enrollment is missing: ${id}`)
    return enrollment
  })
  const mean = members.reduce((sum, item) => sum + item.progressPercent, 0) / members.length
  const rounded = Math.round(mean * 100) / 100
  // Quantization must not turn a genuinely partial program into 0% or 100%.
  const progressPercent = (rounded === 0 || rounded === 100) && rounded !== mean ? mean : rounded
  return {
    state: members.every(item => item.state === 'COMPLETED') ? 'COMPLETED' : mean > 0 ? 'STARTED' : 'ENROLLED',
    progressPercent
  }
}

function deriveHistory (enrollments, supplement) {
  const events = []
  const timelines = new Map(supplement.timelines.map(item => [enrollmentKey(item.learnerId, item.loId), item]))
  const add = (learnerId, type, entityId, occurredAt, extra = {}) => events.push({
    id: `event:${learnerId}:${type}:${entityId}`, learnerId, type, entityId, occurredAt, ...extra, source: 'synthetic-demo'
  })
  for (const enrollment of enrollments) {
    const dates = timelines.get(enrollmentKey(enrollment.learnerId, enrollment.loId))
    assert.ok(dates, 'Every enrollment requires explicit timeline evidence')
    const prefix = enrollment.loId.startsWith('course:') ? 'COURSE' : 'PROGRAM'
    add(enrollment.learnerId, `${prefix}_ENROLLED`, enrollment.loId, dates.dateEnrolled)
    if (enrollment.state !== 'ENROLLED') add(enrollment.learnerId, `${prefix}_STARTED`, enrollment.loId, dates.dateStarted)
    if (enrollment.state === 'COMPLETED') add(enrollment.learnerId, `${prefix}_COMPLETED`, enrollment.loId, dates.dateCompleted)
    if (enrollment.state === 'STARTED') add(enrollment.learnerId, `${prefix}_PROGRESS_UPDATED`, enrollment.loId,
      dates.dateProgressUpdated, { progressPercent: enrollment.progressPercent })
  }
  for (const goal of supplement.goals) {
    add(goal.learnerId, 'GOAL_CREATED', goal.id, goal.createdAt)
    add(goal.learnerId, 'GOAL_UPDATED', goal.id, goal.updatedAt, { status: goal.status })
  }
  for (const session of supplement.sessions) add(session.learnerId, 'SESSION_COMPLETED', session.id, session.endedAt)
  for (const assessment of supplement.assessments) add(assessment.learnerId, 'ASSESSMENT_RECORDED', assessment.id, assessment.assessedAt)
  for (const achievement of supplement.achievements) add(achievement.learnerId, 'ACHIEVEMENT_AWARDED', achievement.id, achievement.awardedAt)
  return events.sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt) ||
    EVENT_TYPES.indexOf(a.type) - EVENT_TYPES.indexOf(b.type) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

function validateRichActivity ({ learners, learnerActivity, catalog, supplement }) {
  validateFixtures(learners, learnerActivity)
  assert.ok(isRecord(catalog), 'The Phase 14 catalog is required')
  assert.equal(canonicalHash(learners), BASELINE_HASHES.learners, 'Original ten learner profiles changed')
  assert.equal(canonicalHash(learnerActivity), BASELINE_HASHES.activity, 'Original four activity records changed')
  assert.equal(canonicalHash({ courses: catalog.courses, learningPrograms: catalog.learningPrograms }), BASELINE_HASHES.catalog,
    'Phase 14 catalog records changed')
  fields(supplement, [
    'schemaVersion', 'demoOnly', 'source', 'notice', 'asOf', 'simulationStart', 'baselineLearnersSha256',
    'baselineActivitySha256', 'catalogRecordsSha256', 'sessionCoverage', 'enrollments', 'timelines',
    'goals', 'skills', 'assessments', 'history', 'sessions', 'achievements', 'certificates', 'courseAvailability'
  ], [], 'Activity supplement')
  assert.equal(supplement.schemaVersion, 2, 'Unsupported activity schemaVersion')
  assert.equal(supplement.demoOnly, true, 'Rich activity must be demo-only')
  assert.equal(supplement.source, 'synthetic-demo', 'Rich activity must be synthetic')
  assert.equal(supplement.notice, NOTICE, 'Rich activity provenance notice is required')
  assert.equal(supplement.asOf, AS_OF, 'Rich activity must use the fixed asOf')
  assert.equal(supplement.simulationStart, SIMULATION_START, 'Rich activity must use the fixed simulation start')
  assert.equal(supplement.baselineLearnersSha256, BASELINE_HASHES.learners, 'Learner baseline marker changed')
  assert.equal(supplement.baselineActivitySha256, BASELINE_HASHES.activity, 'Activity baseline marker changed')
  assert.equal(supplement.catalogRecordsSha256, BASELINE_HASHES.catalog, 'Catalog baseline marker changed')
  for (const name of ['sessionCoverage', 'enrollments', 'timelines', 'goals', 'skills', 'assessments', 'history', 'sessions', 'achievements', 'certificates', 'courseAvailability']) {
    list(supplement[name], name)
  }
  for (const enrollment of supplement.enrollments) {
    fields(enrollment, ['learnerId', 'loId', 'state', 'progressPercent'], [], 'Supplemental enrollment')
  }
  const merged = { ...learnerActivity, enrollments: [...learnerActivity.enrollments, ...supplement.enrollments] }
  validateFixtures(learners, merged)
  const catalogById = validateCatalogReferences(catalog, merged)
  const profiles = new Map(learners.learners.map(item => [item.id, item]))
  const enrollments = new Map(merged.enrollments.map(item => [enrollmentKey(item.learnerId, item.loId), item]))
  const index = (name, required, optional = []) => {
    const result = new Map()
    for (const item of supplement[name]) {
      fields(item, ['id', 'learnerId', 'source', ...required], optional, name)
      text(item.id, `${name} ID`)
      assert.ok(profiles.has(item.learnerId), `${name} references an unknown learner`)
      assert.equal(item.source, 'synthetic-demo', `${name} must be explicitly synthetic`)
      assert.ok(!result.has(item.id), `Duplicate ${name} ID`)
      result.set(item.id, item)
    }
    return result
  }
  const timelineIds = index('timelines', ['loId', 'dateEnrolled'], ['dateStarted', 'dateCompleted', 'dateProgressUpdated'])
  const timelines = new Map()
  for (const item of timelineIds.values()) {
    const key = enrollmentKey(item.learnerId, item.loId)
    const enrollment = enrollments.get(key)
    assert.ok(enrollment && !timelines.has(key), 'Timeline references a missing or duplicate enrollment')
    const enrolled = within(item.dateEnrolled, 'Enrollment date')
    const expected = enrollment.state === 'ENROLLED' ? [] : enrollment.state === 'STARTED'
      ? ['dateStarted', 'dateProgressUpdated'] : ['dateStarted', 'dateCompleted']
    for (const name of DATE_FIELDS.slice(1)) assert.equal(Object.hasOwn(item, name), expected.includes(name), 'Timeline fields contradict enrollment state')
    if (enrollment.state !== 'ENROLLED') {
      const start = within(item.dateStarted, 'Start date')
      assert.ok(start > enrolled, 'Enrollment must precede start')
      const end = within(item[enrollment.state === 'COMPLETED' ? 'dateCompleted' : 'dateProgressUpdated'], 'Current activity date')
      assert.ok(end > start, 'Start must precede completion or progress update')
    }
    timelines.set(key, item)
  }
  assert.equal(timelines.size, enrollments.size, 'Every enrollment requires exactly one timeline')
  for (const enrollment of merged.enrollments.filter(item => item.loId.startsWith('course:') && item.state !== 'ENROLLED')) {
    const item = catalogById.get(enrollment.loId).item
    for (const prerequisite of item.prerequisites || []) {
      const evidence = enrollments.get(enrollmentKey(enrollment.learnerId, prerequisite))
      assert.equal(evidence?.state, 'COMPLETED', 'Started courses require completed explicit prerequisites')
      assert.ok(timestamp(timelines.get(enrollmentKey(enrollment.learnerId, prerequisite)).dateCompleted, 'Prerequisite completion') <=
        timestamp(timelines.get(enrollmentKey(enrollment.learnerId, enrollment.loId)).dateStarted, 'Course start'), 'Prerequisite completed after course start')
    }
  }
  for (const enrollment of supplement.enrollments.filter(item => item.loId.startsWith('learningProgram:'))) {
    const program = catalogById.get(enrollment.loId).item
    const derived = deriveProgramProgress(program.courseIds, enrollments, enrollment.learnerId)
    assert.equal(enrollment.state, derived.state, 'Program state contradicts member activity')
    assert.equal(enrollment.progressPercent, derived.progressPercent, 'Program progress contradicts member activity')
    const dates = timelines.get(enrollmentKey(enrollment.learnerId, enrollment.loId))
    const members = program.courseIds.map(id => timelines.get(enrollmentKey(enrollment.learnerId, id)))
    assert.ok(members.every(member => Date.parse(member.dateEnrolled) >= Date.parse(dates.dateEnrolled)), 'Program must be enrolled before its seeded course enrollments')
    if (enrollment.state !== 'ENROLLED') {
      const starts = members.filter(member => member.dateStarted).map(member => Date.parse(member.dateStarted))
      assert.equal(Date.parse(dates.dateStarted), Math.min(...starts), 'Program start must match its first member start')
    }
    if (enrollment.state === 'COMPLETED') {
      assert.equal(Date.parse(dates.dateCompleted), Math.max(...members.map(member => Date.parse(member.dateCompleted))),
        'Program completion must match its last required course completion')
    } else if (enrollment.state === 'STARTED') {
      const latest = Math.max(...members.map(member => Math.max(...DATE_FIELDS
        .filter(field => member[field]).map(field => Date.parse(member[field])))))
      assert.equal(Date.parse(dates.dateProgressUpdated), latest, 'Program update must match its latest member evidence')
    }
  }

  const coverage = new Map()
  for (const item of supplement.sessionCoverage) {
    fields(item, ['learnerId', 'available', 'source'])
    assert.ok(profiles.has(item.learnerId) && !coverage.has(item.learnerId), 'Invalid or duplicate session coverage learner')
    assert.equal(typeof item.available, 'boolean', 'Session availability must be explicit')
    assert.equal(item.source, 'synthetic-demo', 'Session coverage must be synthetic')
    coverage.set(item.learnerId, item.available)
  }
  assert.equal(coverage.size, profiles.size, 'Session availability must cover all ten learners')
  const availability = new Map()
  for (const item of supplement.courseAvailability) {
    fields(item, ['loId', 'availableFrom', 'source'])
    assert.equal(catalogById.get(item.loId)?.type, 'course', 'Availability references an invalid course')
    assert.ok(!availability.has(item.loId), 'Duplicate course availability evidence')
    assert.equal(item.source, 'synthetic-demo', 'Availability evidence must be synthetic')
    availability.set(item.loId, within(item.availableFrom, 'Synthetic course availability'))
  }
  const sessions = index('sessions', ['loId', 'startedAt', 'endedAt', 'durationMinutes', 'state'])
  const perLearnerSessions = new Map()
  const sessionCourses = new Set()
  for (const item of sessions.values()) {
    const key = enrollmentKey(item.learnerId, item.loId)
    const enrollment = enrollments.get(key)
    assert.ok(enrollment && item.loId.startsWith('course:') && enrollment.state !== 'ENROLLED', 'Session requires a started course enrollment')
    assert.equal(coverage.get(item.learnerId), true, 'Session contradicts unavailable coverage')
    assert.equal(item.state, 'COMPLETED', 'Unsupported session state')
    assert.ok(Number.isSafeInteger(item.durationMinutes) && item.durationMinutes > 0, 'Session duration must be positive integer minutes')
    const start = within(item.startedAt, 'Session start')
    const end = within(item.endedAt, 'Session end')
    assert.equal(end - start, item.durationMinutes * 60000, 'Session interval does not match duration')
    const dates = timelines.get(key)
    assert.ok(start >= Date.parse(dates.dateStarted), 'Session precedes enrollment or course start')
    assert.ok(availability.has(item.loId) && start >= availability.get(item.loId), 'Session precedes explicit synthetic course availability')
    assert.ok(end <= Date.parse(dates.dateCompleted || dates.dateProgressUpdated), 'Session follows the current course completion/progress evidence')
    const values = perLearnerSessions.get(item.learnerId) || []
    values.push(item)
    perLearnerSessions.set(item.learnerId, values)
    sessionCourses.add(item.loId)
  }
  assert.equal(availability.size, sessionCourses.size, 'Availability evidence must correspond to session courses')
  for (const [learnerId, available] of coverage) {
    const values = (perLearnerSessions.get(learnerId) || []).sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt))
    for (let i = 1; i < values.length; i++) assert.ok(Date.parse(values[i].startedAt) >= Date.parse(values[i - 1].endedAt), 'Learning sessions overlap')
    if (available) {
      for (const enrollment of merged.enrollments.filter(item => item.learnerId === learnerId && item.loId.startsWith('course:') && item.state !== 'ENROLLED')) {
        assert.ok(values.some(item => item.loId === enrollment.loId), 'Available session coverage is missing studied-course logs')
      }
    }
  }

  const goals = index('goals', ['title', 'description', 'relatedLoIds', 'targetSkillIds', 'status', 'createdAt', 'updatedAt'], ['targetDate', 'completedAt'])
  const skills = index('skills', ['skillId', 'label', 'evidence'])
  const assessments = index('assessments', ['skillId', 'score', 'scoreScale', 'assessedAt', 'assessmentSource', 'rubricId'])
  const skillPairs = new Map()
  for (const skill of skills.values()) {
    text(skill.skillId, 'Skill identifier')
    text(skill.label, 'Skill label')
    const key = enrollmentKey(skill.learnerId, skill.skillId)
    assert.ok(!skillPairs.has(key), 'Duplicate learner skill')
    skillPairs.set(key, skill)
  }
  for (const goal of goals.values()) {
    text(goal.title, 'Goal title')
    text(goal.description, 'Goal description')
    references(goal.relatedLoIds, 'Goal learning references', 1)
    references(goal.targetSkillIds, 'Goal skill targets', 1)
    assert.ok(['ACTIVE', 'COMPLETED', 'PAUSED'].includes(goal.status), 'Unsupported goal status')
    const created = within(goal.createdAt, 'Goal creation')
    const updated = within(goal.updatedAt, 'Goal update')
    assert.ok(updated > created, 'Goal update must follow creation')
    if (goal.targetDate !== undefined) assert.ok(timestamp(goal.targetDate, 'Goal target') > created, 'Goal target must follow creation')
    assert.equal(Object.hasOwn(goal, 'completedAt'), goal.status === 'COMPLETED', 'Goal completion timestamp contradicts its state')
    if (goal.status === 'COMPLETED') assert.equal(within(goal.completedAt, 'Goal completion'), updated, 'Goal completion must match its explicit status update')
    for (const id of goal.relatedLoIds) {
      assert.ok(catalogById.has(id), 'Goal references an unknown course/program')
      if (goal.status === 'COMPLETED') {
        const key = enrollmentKey(goal.learnerId, id)
        assert.equal(enrollments.get(key)?.state, 'COMPLETED', 'Completed goal lacks completed activity')
        assert.ok(Date.parse(timelines.get(key).dateCompleted) <= updated, 'Goal completed before its learning evidence')
      }
    }
    for (const id of goal.targetSkillIds) assert.ok(skillPairs.has(enrollmentKey(goal.learnerId, id)), 'Goal target skill is missing')
  }
  const referencedAssessments = new Set()
  for (const assessment of assessments.values()) {
    assert.ok(skillPairs.has(enrollmentKey(assessment.learnerId, assessment.skillId)), 'Assessment skill/learner reference is missing')
    assessmentLevel(assessment.score)
    assert.equal(assessment.scoreScale, 100, 'Assessment scale must be 0-100')
    assert.equal(assessment.rubricId, RUBRIC.id, 'Unknown synthetic assessment rubric')
    assert.equal(assessment.assessmentSource, 'fictional-practice-exercise', 'Assessment source must be explicitly fictional')
    within(assessment.assessedAt, 'Assessment date')
  }
  for (const skill of skills.values()) {
    list(skill.evidence, 'Skill evidence', 1)
    const seen = new Set()
    for (const evidence of skill.evidence) {
      fields(evidence, ['type', 'refId'])
      const key = `${evidence.type}/${evidence.refId}`
      assert.ok(!seen.has(key), 'Duplicate skill evidence')
      seen.add(key)
      if (evidence.type === 'PROFILE_DECLARATION' || evidence.type === 'INTEREST') {
        const values = evidence.type === 'PROFILE_DECLARATION' ? profiles.get(skill.learnerId).skills || [] : profiles.get(skill.learnerId).interests
        assert.ok(evidence.refId === skill.learnerId && values.includes(skill.label), 'Skill declaration/interest lacks profile evidence')
      } else if (evidence.type === 'GOAL') {
        const goal = goals.get(evidence.refId)
        assert.ok(goal?.learnerId === skill.learnerId && goal.targetSkillIds.includes(skill.skillId), 'Skill goal evidence does not resolve')
      } else if (evidence.type === 'COURSE_COMPLETION') {
        const enrollment = enrollments.get(enrollmentKey(skill.learnerId, evidence.refId))
        assert.ok(enrollment?.state === 'COMPLETED' && catalogById.get(evidence.refId)?.type === 'course' &&
          catalogById.get(evidence.refId).item.skills?.includes(skill.label), 'Skill completion evidence does not support this skill')
      } else if (evidence.type === 'ASSESSMENT') {
        const assessment = assessments.get(evidence.refId)
        assert.ok(assessment?.learnerId === skill.learnerId && assessment.skillId === skill.skillId, 'Skill assessment evidence does not resolve')
        referencedAssessments.add(evidence.refId)
      } else assert.fail('Unsupported skill evidence type')
    }
  }
  assert.equal(referencedAssessments.size, assessments.size, 'Assessment records must be referenced by their learner skill')
  for (const goal of goals.values()) for (const id of goal.targetSkillIds) {
    assert.ok(skillPairs.get(enrollmentKey(goal.learnerId, id)).evidence.some(item => item.type === 'GOAL' && item.refId === goal.id),
      'Goal skill target lacks matching evidence')
  }

  const achievements = index('achievements', ['title', 'description', 'loId', 'awardedAt', 'type', 'certificateId'])
  const certificates = index('certificates', ['achievementId', 'title', 'issuedAt', 'type'])
  for (const achievement of achievements.values()) {
    text(achievement.title, 'Achievement title')
    text(achievement.description, 'Achievement description')
    assert.ok(achievement.title.startsWith('Demo award: '), 'Achievement must be visibly synthetic')
    const key = enrollmentKey(achievement.learnerId, achievement.loId)
    assert.equal(enrollments.get(key)?.state, 'COMPLETED', 'Achievement lacks completed learning evidence')
    assert.equal(achievement.type, achievement.loId.startsWith('course:') ? 'COURSE_COMPLETION' : 'PROGRAM_COMPLETION', 'Achievement type/reference mismatch')
    assert.ok(within(achievement.awardedAt, 'Achievement award') >= Date.parse(timelines.get(key).dateCompleted), 'Achievement precedes completion')
    if (achievement.certificateId !== null) {
      const certificate = certificates.get(achievement.certificateId)
      assert.ok(certificate?.learnerId === achievement.learnerId && certificate.achievementId === achievement.id, 'Achievement certificate does not resolve')
    }
  }
  for (const certificate of certificates.values()) {
    const achievement = achievements.get(certificate.achievementId)
    assert.ok(achievement?.learnerId === certificate.learnerId && achievement.certificateId === certificate.id, 'Certificate lacks matching explicit award')
    assert.equal(certificate.type, 'SYNTHETIC_COMPLETION_RECORD', 'Certificate must not claim an official qualification')
    text(certificate.title, 'Certificate title')
    assert.ok(certificate.title.startsWith('Synthetic completion record: '), 'Certificate must be visibly synthetic')
    assert.ok(within(certificate.issuedAt, 'Certificate issue') >= Date.parse(achievement.awardedAt), 'Certificate precedes award')
  }
  const history = index('history', ['type', 'entityId', 'occurredAt'], ['progressPercent', 'status'])
  for (const event of history.values()) {
    assert.ok(EVENT_TYPES.includes(event.type), 'Unknown history event type')
    within(event.occurredAt, 'History timestamp')
  }
  assert.deepEqual(structuredClone(supplement.history), structuredClone(deriveHistory(merged.enrollments, supplement)),
    'History must exactly and chronologically match its enrollment/session/goal/assessment/award evidence')
  return structuredClone(merged)
}

module.exports = {
  validateRichActivity, deriveHistory, deriveProgramProgress, assessmentLevel, canonicalHash,
  enrollmentKey, BASELINE_HASHES, AS_OF, SIMULATION_START, NOTICE, DATE_FIELDS, EVENT_TYPES, RUBRIC
}
