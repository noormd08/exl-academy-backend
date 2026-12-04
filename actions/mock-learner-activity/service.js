/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const assert = require('node:assert/strict')
const {
  validateRichActivity, enrollmentKey, assessmentLevel, RUBRIC
} = require('./validation')

/** Pure validated merging and selected-learner evidence; the existing API adapter owns I/O. */
function buildRichLearnerActivity ({ learnerId, learners, learnerActivity, catalog, supplement }) {
  const merged = validateRichActivity({ learners, learnerActivity, catalog, supplement })
  assert.ok(learners.learners.some(learner => learner.id === learnerId), 'Unknown demo learner ID')
  const selected = name => supplement[name].filter(item => item.learnerId === learnerId)
  const timelines = new Map(selected('timelines').map(item => [item.loId, item]))
  const goals = selected('goals')
  const sessions = selected('sessions')
  const assessments = selected('assessments')
  const achievements = selected('achievements')
  const certificates = selected('certificates')
  const available = supplement.sessionCoverage.find(item => item.learnerId === learnerId).available
  const minutes = available ? sessions.reduce((sum, item) => sum + item.durationMinutes, 0) : null
  const skills = selected('skills').map(skill => {
    const evidence = assessments.filter(item => item.skillId === skill.skillId)
      .sort((a, b) => Date.parse(b.assessedAt) - Date.parse(a.assessedAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    const latest = evidence[0]
    return {
      ...skill,
      proficiency: latest ? {
        label: assessmentLevel(latest.score),
        score: latest.score,
        scoreScale: latest.scoreScale,
        assessedAt: latest.assessedAt,
        assessmentId: latest.id,
        rubricId: latest.rubricId,
        synthetic: true
      } : null
    }
  })
  const byId = new Map(catalog.learningPrograms.map(item => [item.id, item]))
  const enrollments = new Map(merged.enrollments.map(item => [enrollmentKey(item.learnerId, item.loId), item]))
  const original = new Set(learnerActivity.enrollments.map(item => enrollmentKey(item.learnerId, item.loId)))
  const programs = merged.enrollments.filter(item => item.learnerId === learnerId && item.loId.startsWith('learningProgram:'))
    .map(item => {
      const legacy = original.has(enrollmentKey(learnerId, item.loId))
      const courseIds = legacy ? null : byId.get(item.loId).courseIds
      return {
        loId: item.loId,
        progressBasis: legacy ? 'recorded-legacy' : 'course-progress-mean-v1',
        courseIds,
        requiredCourseCount: courseIds ? courseIds.length : null,
        completedCourseCount: courseIds ? courseIds.filter(id =>
          enrollments.get(enrollmentKey(learnerId, id)).state === 'COMPLETED').length : null
      }
    })
  return structuredClone({
    learnerActivity: merged,
    timelines,
    learning: {
      schemaVersion: 2,
      demoOnly: true,
      source: 'synthetic-demo',
      asOf: supplement.asOf,
      sessionCoverage: { available, scope: 'seeded-recorded-sessions', simulationStart: supplement.simulationStart },
      programs,
      goals,
      skills,
      assessments,
      assessmentRubric: RUBRIC,
      history: selected('history'),
      sessions,
      achievements,
      certificates,
      statistics: {
        recordedLearningMinutes: minutes,
        recordedLearningHours: minutes === null ? null : Math.round((minutes / 60) * 100) / 100,
        completedSessionCount: available ? sessions.length : null,
        goalCounts: {
          active: goals.filter(item => item.status === 'ACTIVE').length,
          completed: goals.filter(item => item.status === 'COMPLETED').length,
          paused: goals.filter(item => item.status === 'PAUSED').length
        },
        assessedSkillCount: skills.filter(item => item.proficiency !== null).length,
        completionEvidenceSkillCount: skills.filter(item => item.evidence.some(evidence => evidence.type === 'COURSE_COMPLETION')).length,
        achievementCount: achievements.length,
        certificateCount: certificates.length
      }
    }
  })
}

module.exports = { buildRichLearnerActivity }
