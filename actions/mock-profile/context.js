/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const assert = require('node:assert/strict')
const profiles = require('../../mocks/role-profiles.mock.json')
const roleLearners = require('../../mocks/role-learners.mock.json')
const catalog = require('../../mocks/for-you-catalog.v2.mock.json')
const { validateExpandedCatalog } = require('../mock-catalog/validation')
const { buildMockLearnerContext } = require('../mock-learner-context/service')
const { normalizeMockProfile } = require('./service')
const { AS_OF, SIMULATION_START, RUBRIC } = require('../mock-learner-activity/validation')

function roleEvidence (learnerContext, profileContext) {
  const { learner, activity } = learnerContext
  for (const field of ['awards', 'certificates']) {
    assert.ok(Array.isArray(roleLearners[field]), `Missing synthetic ${field}`)
    assert.equal(new Set(roleLearners[field].map(item => item.id)).size, roleLearners[field].length,
      `Duplicate synthetic ${field}`)
  }
  const learnerIds = new Set(roleLearners.learners.map(item => item.id))
  const awards = roleLearners.awards
  const certificates = roleLearners.certificates
  const validTime = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString() === value && value >= SIMULATION_START && value <= AS_OF
  for (const award of awards) {
    assert.ok(learnerIds.has(award.learnerId) && award.source === 'synthetic-demo' &&
      award.type === 'COURSE_COMPLETION' && typeof award.id === 'string' && /^achievement:[a-z0-9-]+$/.test(award.id) &&
      typeof award.title === 'string' && award.title.trim() && typeof award.description === 'string' &&
      award.description.trim() && validTime(award.awardedAt), 'Invalid synthetic role award')
    assert.ok(roleLearners.enrollments.some(item => item.learnerId === award.learnerId &&
      item.loId === award.loId && item.state === 'COMPLETED' && item.progressPercent === 100),
    'Synthetic role award requires completed course evidence')
    assert.ok(certificates.some(item => item.id === award.certificateId &&
      item.learnerId === award.learnerId && item.achievementId === award.id),
    'Synthetic role award requires its own completion record')
  }
  for (const certificate of certificates) {
    const award = awards.find(item => item.id === certificate.achievementId)
    assert.ok(award && certificate.source === 'synthetic-demo' &&
      certificate.type === 'SYNTHETIC_COMPLETION_RECORD' && /^certificate:[a-z0-9-]+$/.test(certificate.id) &&
      certificate.learnerId === award.learnerId && award.certificateId === certificate.id &&
      validTime(certificate.issuedAt) && certificate.issuedAt >= award.awardedAt,
    'Invalid synthetic role completion record')
  }
  const declarations = learner.skills ?? []
  assert.ok(declarations.length === profileContext.skills.length &&
    declarations.every((skill, index) => skill === profileContext.skills[index]),
  'Profile skill declarations must match the role learner')
  const skills = profileContext.skills.map((label, index) => ({
    id: `role-skill:${learner.id}:${index}`, learnerId: learner.id, source: 'synthetic-demo',
    skillId: `role-skill:${index}`, label,
    evidence: [{ type: 'PROFILE_DECLARATION', refId: learner.id }], proficiency: null
  }))
  const selectedAwards = awards.filter(item => item.learnerId === learner.id)
  const selectedCertificates = certificates.filter(item => item.learnerId === learner.id)
  return {
    schemaVersion: 2, demoOnly: true, source: 'synthetic-demo', asOf: AS_OF,
    sessionCoverage: { available: false, scope: 'seeded-recorded-sessions', simulationStart: SIMULATION_START },
    programs: activity.enrollments.filter(item => item.type === 'learningProgram').map(item => ({
      loId: item.loId, progressBasis: 'recorded',
      courseIds: item.catalogItem.courseIds ?? null,
      requiredCourseCount: item.catalogItem.courseIds?.length ?? null,
      completedCourseCount: null
    })),
    goals: [], skills, assessments: [], assessmentRubric: RUBRIC, history: [], sessions: [],
    achievements: selectedAwards, certificates: selectedCertificates,
    statistics: {
      recordedLearningMinutes: null, recordedLearningHours: null, completedSessionCount: null,
      goalCounts: { active: 0, completed: 0, paused: 0 },
      assessedSkillCount: 0, completionEvidenceSkillCount: 0,
      achievementCount: selectedAwards.length, certificateCount: selectedCertificates.length
    }
  }
}

function loadRoleContext (learnerId) {
  assert.equal(profiles.schemaVersion, 1)
  assert.equal(profiles.demoOnly, true)
  assert.equal(profiles.source, 'synthetic-demo')
  assert.equal(roleLearners.schemaVersion, 1)
  assert.equal(roleLearners.demoOnly, true)
  assert.equal(roleLearners.source, 'synthetic-demo')
  assert.ok(Array.isArray(profiles.profiles))
  assert.equal(new Set(profiles.profiles.map(profile => profile.learnerId)).size, profiles.profiles.length,
    'Duplicate synthetic profile mapping')
  const profile = profiles.profiles.find(item => item.learnerId === learnerId)
  if (!profile) {
    const error = new Error('Unknown synthetic role learner.')
    error.status = 404
    error.code = 'ROLE_LEARNER_UNKNOWN'
    throw error
  }
  validateExpandedCatalog(catalog)
  const metadata = { schemaVersion: 1, demoOnly: true, source: 'synthetic-demo' }
  const learnerContext = buildMockLearnerContext({
    learnerId,
    learners: { ...metadata, learners: roleLearners.learners },
    learnerActivity: { ...metadata, enrollments: roleLearners.enrollments },
    catalog: { courses: catalog.courses, learningPrograms: catalog.learningPrograms }
  })
  const profileContext = normalizeMockProfile(profile.response)
  learnerContext.learning = roleEvidence(learnerContext, profileContext)
  return { profileContext, learnerContext }
}

module.exports = { loadRoleContext }
