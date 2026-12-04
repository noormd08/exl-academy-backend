/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { LEARNER_ACTIVITY_SEEDS, LEGACY_TIMELINES } = require('./mock-learner-activity-content')
const { validateExpandedCatalog } = require('../actions/mock-catalog/validation')
const { writeProtectedJson } = require('../actions/shared/atomic-json')
const {
  validateRichActivity, deriveHistory, deriveProgramProgress, enrollmentKey,
  BASELINE_HASHES, AS_OF, SIMULATION_START, NOTICE, DATE_FIELDS, RUBRIC
} = require('../actions/mock-learner-activity/validation')

const ROOT = path.join(__dirname, '..')
const OUTPUT_PATH = path.join(ROOT, 'mocks/learner-activity.v2.mock.json')
const INPUT_PATHS = [
  path.join(ROOT, 'mocks/learners.mock.json'),
  path.join(ROOT, 'mocks/learner-activity.mock.json'),
  path.join(ROOT, 'mocks/for-you-catalog.v2.mock.json'),
  path.join(ROOT, 'scripts/for-you-catalog.json')
]
const serialize = value => `${JSON.stringify(value, null, 2)}\n`
const at = (day, offset = 0, hour = 0) => new Date(Date.parse(`${day}T00:00:00.000Z`) + offset * 86400000 + hour * 3600000).toISOString()
const later = (date, milliseconds) => new Date(Date.parse(date) + milliseconds).toISOString()
const skillKey = label => `skill:${label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`

function generateRichActivity ({ learners, learnerActivity, catalog }) {
  validateExpandedCatalog(catalog)
  const data = {
    schemaVersion: 2,
    demoOnly: true,
    source: 'synthetic-demo',
    notice: NOTICE,
    asOf: AS_OF,
    simulationStart: SIMULATION_START,
    baselineLearnersSha256: BASELINE_HASHES.learners,
    baselineActivitySha256: BASELINE_HASHES.activity,
    catalogRecordsSha256: BASELINE_HASHES.catalog,
    sessionCoverage: [],
    enrollments: [],
    timelines: [],
    goals: [],
    skills: [],
    assessments: [],
    history: [],
    sessions: [],
    achievements: [],
    certificates: [],
    courseAvailability: []
  }
  const byId = new Map([...catalog.courses, ...catalog.learningPrograms].map(item => [item.id, item]))
  const snapshots = new Map(learnerActivity.enrollments.map(item => [enrollmentKey(item.learnerId, item.loId), item]))
  const dates = new Map()
  function addTimeline (enrollment, values, minutes) {
    const timeline = {
      id: `timeline:${enrollment.learnerId}:${enrollment.loId}`,
      learnerId: enrollment.learnerId,
      loId: enrollment.loId,
      ...values,
      source: 'synthetic-demo'
    }
    data.timelines.push(timeline)
    dates.set(enrollmentKey(enrollment.learnerId, enrollment.loId), timeline)
    if (enrollment.loId.startsWith('course:') && minutes !== null) {
      for (const [index, durationMinutes] of minutes.entries()) {
        const startedAt = later(timeline.dateStarted, (1 + index * 2) * 3600000)
        data.sessions.push({
          id: `session:${enrollment.learnerId}:${enrollment.loId}:${index + 1}`,
          learnerId: enrollment.learnerId,
          loId: enrollment.loId,
          startedAt,
          endedAt: later(startedAt, durationMinutes * 60000),
          durationMinutes,
          state: 'COMPLETED',
          source: 'synthetic-demo'
        })
      }
    }
  }
  for (const legacy of LEGACY_TIMELINES) {
    const enrollment = snapshots.get(enrollmentKey(legacy.learnerId, legacy.loId))
    assert.ok(enrollment, 'Legacy timeline must reference an unchanged baseline activity')
    const values = { dateEnrolled: at(legacy.enrolledOn, 0, 9) }
    if (legacy.startedOn) values.dateStarted = at(legacy.startedOn, 0, 9)
    if (legacy.completedOn) values.dateCompleted = at(legacy.completedOn, 0, 16)
    if (legacy.progressOn) values.dateProgressUpdated = at(legacy.progressOn, 0, 16)
    addTimeline(enrollment, values, legacy.minutes)
  }
  for (const seed of LEARNER_ACTIVITY_SEEDS) {
    const learner = learners.learners.find(item => item.id === seed.learnerId)
    assert.ok(learner, 'Activity seed references an unknown profile')
    assert.equal(typeof seed.sessionsAvailable, 'boolean', 'Session coverage must be explicitly seeded')
    data.sessionCoverage.push({ learnerId: learner.id, available: seed.sessionsAvailable, source: 'synthetic-demo' })
    for (const [index, [loId, progressPercent, minutes]] of seed.courses.entries()) {
      assert.equal(byId.get(loId)?.typeLabel, 'Course', `Unknown explicit course enrollment: ${loId}`)
      const state = progressPercent === 0 ? 'ENROLLED' : progressPercent === 100 ? 'COMPLETED' : 'STARTED'
      const enrollment = { learnerId: learner.id, loId, state, progressPercent }
      data.enrollments.push(enrollment)
      snapshots.set(enrollmentKey(learner.id, loId), enrollment)
      const values = { dateEnrolled: at(seed.baseDay, index * 2, 9) }
      if (state !== 'ENROLLED') values.dateStarted = at(seed.baseDay, index * 2 + 1, 9)
      if (state === 'COMPLETED') values.dateCompleted = at(seed.baseDay, index * 2 + 1, 16)
      if (state === 'STARTED') values.dateProgressUpdated = at(seed.baseDay, index * 2 + 1, 16)
      addTimeline(enrollment, values, minutes)
    }
    if (seed.programId) {
      const program = byId.get(seed.programId)
      assert.ok(program?.typeLabel === 'Learning program' && Array.isArray(program.courseIds), 'Unknown explicit program enrollment')
      const progress = deriveProgramProgress(program.courseIds, snapshots, learner.id)
      const enrollment = { learnerId: learner.id, loId: program.id, ...progress }
      data.enrollments.push(enrollment)
      snapshots.set(enrollmentKey(learner.id, program.id), enrollment)
      const members = program.courseIds.map(id => dates.get(enrollmentKey(learner.id, id)))
      const values = { dateEnrolled: at(seed.baseDay, 0, 8) }
      if (progress.state !== 'ENROLLED') {
        values.dateStarted = new Date(Math.min(...members.filter(item => item.dateStarted).map(item => Date.parse(item.dateStarted)))).toISOString()
      }
      if (progress.state === 'COMPLETED') {
        values.dateCompleted = new Date(Math.max(...members.map(item => Date.parse(item.dateCompleted)))).toISOString()
      }
      if (progress.state === 'STARTED') {
        values.dateProgressUpdated = new Date(Math.max(...members.flatMap(item =>
          DATE_FIELDS.filter(field => item[field]).map(field => Date.parse(item[field]))))).toISOString()
      }
      addTimeline(enrollment, values, null)
    }
    const skills = new Map()
    const addEvidence = (label, type, refId) => {
      const id = skillKey(label)
      if (!skills.has(id)) skills.set(id, {
        id: `skill-record:${learner.id}:${id}`, learnerId: learner.id, skillId: id, label, evidence: [], source: 'synthetic-demo'
      })
      const skill = skills.get(id)
      assert.equal(skill.label, label, 'Conflicting skill labels share a key')
      if (!skill.evidence.some(item => item.type === type && item.refId === refId)) skill.evidence.push({ type, refId })
      return id
    }
    const goalByKey = new Map()
    const latest = Math.max(...[...dates.values()].filter(item => item.learnerId === learner.id)
      .flatMap(item => DATE_FIELDS.filter(field => item[field]).map(field => Date.parse(item[field]))))
    for (const item of seed.goals) {
      const id = `goal:${learner.id}:${item.key}`
      const target = addEvidence(item.skill, 'GOAL', id)
      const goal = {
        id,
        learnerId: learner.id,
        title: `Demo goal: ${item.title}`,
        description: item.description,
        relatedLoIds: [...item.relatedLoIds],
        targetSkillIds: [target],
        status: item.status,
        createdAt: at(seed.baseDay, 0, 7),
        updatedAt: new Date(latest + 86400000).toISOString(),
        targetDate: '2026-12-31T23:59:59.000Z',
        ...(item.status === 'COMPLETED' ? { completedAt: new Date(latest + 86400000).toISOString() } : {}),
        source: 'synthetic-demo'
      }
      data.goals.push(goal)
      goalByKey.set(item.key, goal)
    }
    for (const label of learner.skills || []) addEvidence(label, 'PROFILE_DECLARATION', learner.id)
    if (learner.interests.length) addEvidence(learner.interests[0], 'INTEREST', learner.id)
    if (seed.completionCourseId) {
      const enrollment = snapshots.get(enrollmentKey(learner.id, seed.completionCourseId))
      assert.equal(enrollment?.state, 'COMPLETED', 'Explicit skill completion evidence must be completed')
      const skill = byId.get(seed.completionCourseId).skills?.[1]
      assert.ok(skill, 'Completion evidence requires an explicit catalog skill')
      addEvidence(skill, 'COURSE_COMPLETION', seed.completionCourseId)
    }
    for (const item of seed.assessments) {
      const goal = goalByKey.get(item.goalKey)
      assert.ok(goal, 'Assessment seed must reference an explicit skill target')
      const skill = skills.get(goal.targetSkillIds[0])
      const assessment = {
        id: `assessment:${learner.id}:${item.key}`,
        learnerId: learner.id,
        skillId: skill.skillId,
        score: item.score,
        scoreScale: 100,
        assessedAt: at(seed.baseDay, item.dayOffset, 18),
        assessmentSource: 'fictional-practice-exercise',
        rubricId: RUBRIC.id,
        source: 'synthetic-demo'
      }
      data.assessments.push(assessment)
      addEvidence(skill.label, 'ASSESSMENT', assessment.id)
    }
    data.skills.push(...skills.values())
    if (seed.award) {
      const enrollment = snapshots.get(enrollmentKey(learner.id, seed.award.loId))
      assert.equal(enrollment?.state, 'COMPLETED', 'Explicit award seed requires completed learning')
      const timeline = dates.get(enrollmentKey(learner.id, seed.award.loId))
      const id = `achievement:${learner.id}:${seed.award.key}`
      const awardedAt = later(timeline.dateCompleted, 86400000)
      const certificateId = seed.award.certificate ? `certificate:${learner.id}:${seed.award.key}` : null
      data.achievements.push({
        id, learnerId: learner.id, title: seed.award.title, description: seed.award.description,
        loId: seed.award.loId, awardedAt,
        type: seed.award.loId.startsWith('course:') ? 'COURSE_COMPLETION' : 'PROGRAM_COMPLETION',
        certificateId, source: 'synthetic-demo'
      })
      if (certificateId) data.certificates.push({
        id: certificateId,
        learnerId: learner.id,
        achievementId: id,
        title: `Synthetic completion record: ${seed.award.title.replace(/^Demo award: /, '')}`,
        issuedAt: later(awardedAt, 3600000),
        type: 'SYNTHETIC_COMPLETION_RECORD',
        source: 'synthetic-demo'
      })
    }
  }
  data.courseAvailability = [...new Set(data.sessions.map(item => item.loId))].sort().map(loId => ({
    loId, availableFrom: SIMULATION_START, source: 'synthetic-demo'
  }))
  data.history = deriveHistory([...learnerActivity.enrollments, ...data.enrollments], data)
  validateRichActivity({ learners, learnerActivity, catalog, supplement: data })
  return data
}

function writeActivityAtomically (output, supplement, inputs) {
  validateRichActivity({ ...inputs, supplement })
  writeProtectedJson(output, serialize(supplement), INPUT_PATHS)
}

function main () {
  assert.ok(process.argv.length === 2 || (process.argv.length === 3 && process.argv[2] === '--check'),
    'Usage: node scripts/generate-learner-activity.js [--check]; output is fixed to the supplemental fixture')
  const read = filename => JSON.parse(fs.readFileSync(filename, 'utf8'))
  const inputs = { learners: read(INPUT_PATHS[0]), learnerActivity: read(INPUT_PATHS[1]), catalog: read(INPUT_PATHS[2]) }
  validateExpandedCatalog(inputs.catalog)
  if (process.argv[2] === '--check') {
    const source = fs.readFileSync(OUTPUT_PATH, 'utf8')
    const supplement = JSON.parse(source)
    validateRichActivity({ ...inputs, supplement })
    assert.equal(source, serialize(generateRichActivity(inputs)), 'Activity fixture differs from its fixed source definitions; regenerate it')
    console.log(JSON.stringify({
      supplementalEnrollments: supplement.enrollments.length, goals: supplement.goals.length,
      skills: supplement.skills.length, assessments: supplement.assessments.length,
      history: supplement.history.length, sessions: supplement.sessions.length,
      achievements: supplement.achievements.length, certificates: supplement.certificates.length
    }, null, 2))
    return
  }
  const supplement = generateRichActivity(inputs)
  writeActivityAtomically(OUTPUT_PATH, supplement, inputs)
  console.log(`Generated ${supplement.enrollments.length} supplemental enrollments and ${supplement.history.length} history events; baseline fixtures/catalog unchanged.`)
}

if (require.main === module) {
  try {
    main()
  } catch (error) {
    console.error(`Rich activity generation/validation failed: ${error.message}`)
    process.exitCode = 1
  }
}

module.exports = { generateRichActivity, writeActivityAtomically }
