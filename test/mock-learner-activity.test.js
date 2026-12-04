const fs = require('node:fs')
const path = require('node:path')
const learners = require('../mocks/learners.mock.json')
const learnerActivity = require('../mocks/learner-activity.mock.json')
const catalog = require('../mocks/for-you-catalog.v2.mock.json')
const supplement = require('../mocks/learner-activity.v2.mock.json')
const {
  validateRichActivity, deriveHistory, deriveProgramProgress, assessmentLevel, enrollmentKey, EVENT_TYPES
} = require('../actions/mock-learner-activity/validation')
const { buildRichLearnerActivity } = require('../actions/mock-learner-activity/service')
const { buildMockLearnerContext } = require('../actions/mock-learner-context/service')
const { generateRichActivity, writeActivityAtomically } = require('../scripts/generate-learner-activity')

const root = path.join(__dirname, '..')
const fixturePath = path.join(root, 'mocks/learner-activity.v2.mock.json')
const inputs = () => structuredClone({ learners, learnerActivity, catalog, supplement })
const contextFor = learnerId => buildMockLearnerContext({
  learnerId, learners, learnerActivity, catalog, learnerActivitySupplement: supplement
})
const programEnrollment = data => data.supplement.enrollments.find(item => item.loId.startsWith('learningProgram:'))

describe('rich synthetic activity and preserved baselines', () => {
  it('merges exactly once without rewriting the four original records or any input', () => {
    const input = inputs()
    const before = structuredClone(input)
    const merged = validateRichActivity(input)
    expect(merged.enrollments).toHaveLength(81)
    expect(input.supplement.enrollments).toHaveLength(77)
    expect(merged.enrollments.slice(0, 4)).toEqual(learnerActivity.enrollments)
    expect(new Set(merged.enrollments.map(item => enrollmentKey(item.learnerId, item.loId))).size).toBe(81)
    expect(merged.enrollments.filter(item => item.loId.startsWith('course:'))).toHaveLength(71)
    expect(merged.enrollments.filter(item => item.loId.startsWith('learningProgram:'))).toHaveLength(10)
    expect(['ENROLLED', 'STARTED', 'COMPLETED'].map(state => merged.enrollments.filter(item => item.state === state).length))
      .toEqual([26, 18, 37])
    merged.enrollments[0].progressPercent = 99
    expect(input).toEqual(before)
  })

  it('generates identical bytes from fixed timestamps even if the current clock changes', () => {
    const input = inputs()
    const source = { learners: input.learners, learnerActivity: input.learnerActivity, catalog: input.catalog }
    const before = structuredClone(source)
    const clock = jest.spyOn(Date, 'now').mockReturnValue(0)
    try {
      const first = `${JSON.stringify(generateRichActivity(source), null, 2)}\n`
      clock.mockReturnValue(4102444800000)
      const second = `${JSON.stringify(generateRichActivity(source), null, 2)}\n`
      expect(second).toBe(first)
      expect(first).toBe(fs.readFileSync(fixturePath, 'utf8'))
      expect(source).toEqual(before)
    } finally {
      clock.mockRestore()
    }
  })

  it.each([
    ['DEMO_USER_001', 8, 2, 3, 4, 1, 43, 11, 350, 1, 0],
    ['DEMO_USER_002', 8, 1, 2, 4, 1, 43, 13, 455, 0, 0],
    ['DEMO_USER_003', 8, 1, 2, 3, 1, 23, 4, 145, 1, 0],
    ['DEMO_USER_004', 8, 1, 3, 4, 3, 49, 14, 490, 1, 1],
    ['DEMO_USER_005', 8, 1, 2, 4, 2, 35, 8, 240, 0, 0],
    ['DEMO_USER_006', 8, 1, 2, 4, 1, 34, 8, 215, 0, 0],
    ['DEMO_USER_007', 8, 1, 2, 4, 0, 48, 16, 575, 1, 1],
    ['DEMO_USER_008', 6, 1, 2, 4, 0, 15, 0, null, 0, 0],
    ['DEMO_USER_009', 7, 1, 3, 5, 1, 36, 9, 275, 0, 0],
    ['DEMO_USER_010', 2, 0, 2, 3, 0, 9, 1, 15, 0, 0]
  ])('returns only %s evidence and reproducible statistics', (
    learnerId, courses, programs, goals, skills, assessments, history, sessions, minutes, achievements, certificates
  ) => {
    const context = contextFor(learnerId)
    expect(context.learner).toEqual(learners.learners.find(item => item.id === learnerId))
    expect(context.summary.courses).toMatchObject({ catalogTotal: 300, activityTotal: courses })
    expect(context.summary.learningPrograms).toMatchObject({ catalogTotal: 30, activityTotal: programs })
    expect(context.activity.enrollments.every(item => item.learnerId === learnerId)).toBe(true)
    const counts = { goals, skills, assessments, history, sessions, achievements, certificates }
    for (const [collection, count] of Object.entries(counts)) {
      expect(context.learning[collection]).toHaveLength(count)
      expect(context.learning[collection].every(item => item.learnerId === learnerId)).toBe(true)
    }
    for (const other of learners.learners.filter(item => item.id !== learnerId)) {
      expect(JSON.stringify(context.learning)).not.toContain(other.id)
    }
    expect(context.learning.statistics.recordedLearningMinutes).toBe(minutes)
    expect(context.learning.statistics.recordedLearningHours).toBe(minutes === null ? null : Math.round((minutes / 60) * 100) / 100)
    expect(context.learning.sessions.reduce((sum, item) => sum + item.durationMinutes, 0)).toBe(minutes === null ? 0 : minutes)
    for (const item of context.activity.enrollments) {
      expect(Number.isFinite(Date.parse(item.dateEnrolled))).toBe(true)
    }
    for (const item of context.activity.enrollments.filter(record => record.state === 'ENROLLED')) {
      expect(item).not.toHaveProperty('dateStarted')
      expect(item).not.toHaveProperty('dateCompleted')
    }
    for (const item of context.activity.enrollments.filter(record => record.state !== 'ENROLLED')) {
      expect(Date.parse(item.dateStarted)).toBeGreaterThan(Date.parse(item.dateEnrolled))
    }
    for (const item of context.activity.enrollments.filter(record => record.state === 'COMPLETED')) {
      expect(Date.parse(item.dateCompleted)).toBeGreaterThan(Date.parse(item.dateStarted))
    }
  })

  it('keeps dated context and all nested evidence detached from source and other requests', () => {
    const input = inputs()
    const before = structuredClone(input)
    const first = buildMockLearnerContext({
      learnerId: 'DEMO_USER_001', ...input, learnerActivitySupplement: input.supplement
    })
    first.learning.goals[0].title = 'Changed output'
    first.learning.skills[0].evidence.push({ type: 'INTEREST', refId: 'Changed output' })
    first.learning.assessmentRubric.bands[0].label = 'Changed output'
    first.activity.enrollments[0].dateEnrolled = 'Changed output'
    expect(input).toEqual(before)
    expect(contextFor('DEMO_USER_001').learning.goals[0].title).not.toBe('Changed output')
  })

  it('preserves baseline-only empty history when no supplement is supplied', () => {
    const context = buildMockLearnerContext({ learnerId: 'DEMO_USER_002', learners, learnerActivity, catalog })
    expect(context.activity.enrollments).toEqual([])
    expect(context.summary.overall.activityTotal).toBe(0)
    expect(context).not.toHaveProperty('learning')
  })

  it('does not turn a future goal target into an enrollment or a history event', () => {
    const context = contextFor('DEMO_USER_001')
    const target = 'course:demo-v2-content-platforms-aep-foundations'
    expect(context.learning.goals.some(goal => goal.relatedLoIds.includes(target))).toBe(true)
    expect(context.activity.enrollments.some(item => item.loId === target)).toBe(false)
    expect(context.learning.history.some(event => event.entityId === target)).toBe(false)
  })

  it('preserves recorded-only legacy program progress without inventing member counts', () => {
    const context = contextFor('DEMO_USER_001')
    expect(context.learning.programs.find(item => item.loId === 'learningProgram:170593')).toEqual({
      loId: 'learningProgram:170593', progressBasis: 'recorded-legacy',
      courseIds: null, requiredCourseCount: null, completedCourseCount: null
    })
    expect(context.activity.enrollments.find(item => item.loId === 'learningProgram:170593'))
      .toMatchObject({ state: 'ENROLLED', progressPercent: 0 })
    const manager = contextFor('DEMO_USER_003')
    expect(manager.activity.enrollments.find(item => item.loId === 'course:16059668').state).toBe('COMPLETED')
    expect(manager.activity.enrollments.find(item => item.loId === 'learningProgram:demo-v2-workfront-collaboration'))
      .toMatchObject({ state: 'ENROLLED', progressPercent: 0 })
  })

  it('retains actual catalog member order and course-derived program progress', () => {
    for (const learner of learners.learners) {
      const context = contextFor(learner.id)
      for (const program of context.learning.programs.filter(item => item.progressBasis !== 'recorded-legacy')) {
        const source = catalog.learningPrograms.find(item => item.id === program.loId)
        expect(program.courseIds).toEqual(source.courseIds)
        const records = new Map(context.activity.enrollments.map(item => [enrollmentKey(learner.id, item.loId), item]))
        const derived = deriveProgramProgress(source.courseIds, records, learner.id)
        expect(context.activity.enrollments.find(item => item.loId === program.loId)).toMatchObject(derived)
      }
    }
    expect(contextFor('DEMO_USER_004').learning.programs[0].completedCourseCount).toBe(6)
  })

  it.each([
    [[0.001, 0], 0.0005],
    [[100, 99.999], (100 + 99.999) / 2]
  ])('does not round genuinely partial member progress %p to an enrolled/completed state', (values, mean) => {
    const ids = ['course:a', 'course:b']
    const records = new Map(ids.map((id, index) => [enrollmentKey('DEMO_USER_001', id), {
      state: values[index] === 100 ? 'COMPLETED' : values[index] === 0 ? 'ENROLLED' : 'STARTED',
      progressPercent: values[index]
    }]))
    expect(deriveProgramProgress(ids, records, 'DEMO_USER_001')).toEqual({ state: 'STARTED', progressPercent: mean })
  })

  it('uses explicit latest assessments rather than completion or estimated study duration', () => {
    const dataScientist = contextFor('DEMO_USER_004')
    const python = dataScientist.learning.skills.find(item => item.label === 'Python fundamentals')
    expect(python.proficiency).toMatchObject({ score: 91, label: 'Advanced practice', synthetic: true })
    expect(dataScientist.learning.assessments.filter(item => item.skillId === python.skillId)).toHaveLength(2)
    const projectManager = contextFor('DEMO_USER_007')
    expect(projectManager.summary.courses.completed).toBe(8)
    expect(projectManager.learning.skills.every(item => item.proficiency === null)).toBe(true)
    expect(projectManager.learning.statistics.assessedSkillCount).toBe(0)
    const hr = contextFor('DEMO_USER_008')
    expect(hr.summary.courses.completed).toBe(1)
    expect(hr.learning.sessions).toEqual([])
    expect(hr.learning.statistics.recordedLearningMinutes).toBeNull()
    expect(hr.learning.statistics.recordedLearningHours).toBeNull()
    expect(contextFor('DEMO_USER_010').learning.statistics.recordedLearningHours).toBe(0.25)
  })

  it('represents an explicitly available empty session history as known zero, not unavailable time', () => {
    const input = inputs()
    const id = 'DEMO_USER_010'
    for (const name of ['enrollments', 'timelines', 'sessions']) {
      input.supplement[name] = input.supplement[name].filter(item => item.learnerId !== id)
    }
    const used = new Set(input.supplement.sessions.map(item => item.loId))
    input.supplement.courseAvailability = input.supplement.courseAvailability.filter(item => used.has(item.loId))
    input.supplement.history = deriveHistory([...input.learnerActivity.enrollments, ...input.supplement.enrollments], input.supplement)
    const result = buildRichLearnerActivity({ ...input, learnerId: id })
    expect(result.learning.sessionCoverage.available).toBe(true)
    expect(result.learning.statistics).toMatchObject({
      recordedLearningMinutes: 0, recordedLearningHours: 0, completedSessionCount: 0
    })
  })

  it.each([
    [0, 'Foundation practice'], [39, 'Foundation practice'], [40, 'Developing practice'],
    [69, 'Developing practice'], [70, 'Applied practice'], [84, 'Applied practice'],
    [85, 'Advanced practice'], [100, 'Advanced practice']
  ])('maps explicit synthetic assessment score %i using the documented rubric', (score, expected) => {
    expect(assessmentLevel(score)).toBe(expected)
  })

  it('treats a valid explicit zero assessment as evidence, not as unavailable proficiency', () => {
    const input = inputs()
    input.supplement.assessments[0].score = 0
    const result = buildRichLearnerActivity({ ...input, learnerId: 'DEMO_USER_001' })
    const assessed = result.learning.skills.find(item => item.proficiency !== null)
    expect(assessed.proficiency).toMatchObject({ score: 0, label: 'Foundation practice', synthetic: true })
  })

  it('distinguishes a completed session, a completed course and an explicit award', () => {
    const context = contextFor('DEMO_USER_010')
    expect(context.learning.sessions[0].state).toBe('COMPLETED')
    expect(context.activity.completedIds).toEqual([])
    expect(context.learning.achievements).toEqual([])
    expect(context.learning.skills.every(item => item.proficiency === null)).toBe(true)
    expect(supplement.achievements).toHaveLength(4)
    expect(supplement.certificates).toHaveLength(2)
    expect(contextFor('DEMO_USER_002').summary.courses.completed).toBe(5)
    expect(contextFor('DEMO_USER_002').learning.achievements).toEqual([])
  })

  it('has unique, chronologically coherent history tied to supporting records', () => {
    expect(supplement.history).toHaveLength(335)
    expect(new Set(supplement.history.map(item => item.id)).size).toBe(335)
    expect(supplement.history.every(item => EVENT_TYPES.includes(item.type))).toBe(true)
    for (const learner of learners.learners) {
      const events = contextFor(learner.id).learning.history
      expect(events.every((item, index) => index === 0 || Date.parse(item.occurredAt) >= Date.parse(events[index - 1].occurredAt))).toBe(true)
    }
  })

  it.each([
    'mocks/learners.mock.json', 'mocks/learner-activity.mock.json',
    'mocks/for-you-catalog.v2.mock.json', 'scripts/for-you-catalog.json'
  ])('cannot overwrite source fixture %s', file => {
    expect(() => writeActivityAtomically(path.join(root, file), supplement, { learners, learnerActivity, catalog }))
      .toThrow('must never be overwritten')
  })

  it('validates before writing and preserves a previous output on failure', () => {
    const directory = fs.mkdtempSync(path.join(process.env.TMPDIR, 'exl-phase15-activity-'))
    const output = path.join(directory, 'activity.json')
    fs.writeFileSync(output, 'previous output')
    const invalid = structuredClone(supplement)
    invalid.enrollments[0].progressPercent = 101
    try {
      expect(() => writeActivityAtomically(output, invalid, { learners, learnerActivity, catalog })).toThrow()
      expect(fs.readFileSync(output, 'utf8')).toBe('previous output')
      expect(fs.readdirSync(directory)).toEqual(['activity.json'])
    } finally {
      fs.unlinkSync(output)
      fs.rmdirSync(directory)
    }
  })
})

describe('strict rich activity validation', () => {
  it.each([
    ['profiles', input => { input.learners.learners[0].interests.push('Changed profile') }],
    ['baseline activity', input => { input.learnerActivity.enrollments[0].progressPercent = 41 }],
    ['catalog', input => { input.catalog.courses[19].durationMinutes++ }]
  ])('rejects changed preserved %s', (name, mutate) => {
    const input = inputs()
    mutate(input)
    expect(() => validateRichActivity(input)).toThrow('changed')
  })

  it.each([
    ['wrong schema version', data => { data.schemaVersion = 1 }],
    ['non-demo data', data => { data.demoOnly = false }],
    ['wrong provenance', data => { data.source = 'actual-records' }],
    ['missing notice', data => { delete data.notice }],
    ['changed clock anchor', data => { data.asOf = '2027-01-01T00:00:00.000Z' }],
    ['duplicate supplemental enrollment', data => { data.enrollments.push(data.enrollments[0]) }],
    ['duplicate original enrollment', data => { data.enrollments.push(learnerActivity.enrollments[0]) }],
    ['unknown learner', data => { data.enrollments[0].learnerId = 'DEMO_USER_999' }],
    ['missing course', data => { data.enrollments[0].loId = 'course:missing-demo-reference' }],
    ['invalid course state', data => { data.enrollments[0].state = 'PAUSED' }],
    ['contradictory course progress', data => { data.enrollments[0].progressPercent = 40 }],
    ['string course progress', data => { data.enrollments[0].progressPercent = '100' }],
    ['duplicate timeline ID', data => { data.timelines.push(data.timelines[0]) }],
    ['missing completion date', data => { delete data.timelines[1].dateCompleted }],
    ['missing start date', data => { delete data.timelines[0].dateStarted }],
    ['invented enrolled start', data => { data.timelines[2].dateStarted = data.timelines[2].dateEnrolled }],
    ['invalid calendar date', data => { data.timelines[0].dateStarted = '2026-09-31T09:00:00.000Z' }],
    ['start before enrollment', data => { data.timelines[0].dateStarted = '2026-09-01T09:00:00.000Z' }],
    ['future completion', data => { data.timelines[1].dateCompleted = '2026-12-10T16:00:00.000Z' }],
    ['program contradiction', data => { programEnrollment({ supplement: data }).progressPercent++ }],
    ['program update before evidence', data => {
      const enrollment = programEnrollment({ supplement: data })
      const timeline = data.timelines.find(item => item.learnerId === enrollment.learnerId && item.loId === enrollment.loId)
      timeline.dateProgressUpdated = '2026-10-02T10:00:00.000Z'
    }],
    ['missing coverage', data => { data.sessionCoverage.pop() }],
    ['ambiguous coverage', data => { data.sessionCoverage[0].available = 'yes' }],
    ['coverage contradicts sessions', data => { data.sessionCoverage[0].available = false }],
    ['duplicate session', data => { data.sessions.push(data.sessions[0]) }],
    ['invalid duration', data => { data.sessions[0].durationMinutes = 0 }],
    ['duration/interval mismatch', data => { data.sessions[0].durationMinutes++ }],
    ['unknown session course', data => { data.sessions[0].loId = 'course:missing-demo-reference' }],
    ['cross-learner session', data => { data.sessions[0].learnerId = 'DEMO_USER_010' }],
    ['unsupported session state', data => { data.sessions[0].state = 'IN_PROGRESS' }],
    ['late course availability', data => { data.courseAvailability.find(item => item.loId === data.sessions[0].loId).availableFrom = '2026-09-04T00:00:00.000Z' }],
    ['duplicate goal', data => { data.goals.push(data.goals[0]) }],
    ['invalid goal status', data => { data.goals[0].status = 'DONE' }],
    ['goal without a reference', data => { data.goals[0].relatedLoIds = [] }],
    ['unknown goal course', data => { data.goals[0].relatedLoIds = ['course:missing-demo-reference'] }],
    ['missing target skill', data => { data.goals[0].targetSkillIds = ['skill:missing'] }],
    ['goal update before creation', data => { data.goals[0].updatedAt = data.goals[0].createdAt }],
    ['unsupported completed goal', data => { data.goals[0].status = 'COMPLETED'; data.goals[0].completedAt = data.goals[0].updatedAt }],
    ['URL in goal', data => { data.goals[0].description = 'https://example.invalid/goal' }],
    ['duplicate skill', data => { data.skills.push(data.skills[0]) }],
    ['invented raw proficiency', data => { data.skills[0].proficiency = 'Advanced' }],
    ['unknown skill evidence', data => { data.skills[0].evidence[0].type = 'ASSUMED' }],
    ['unknown skill goal', data => { data.skills[0].evidence[0].refId = 'goal:missing' }],
    ['duplicate assessment', data => { data.assessments.push(data.assessments[0]) }],
    ['out-of-range score', data => { data.assessments[0].score = 101 }],
    ['string score', data => { data.assessments[0].score = '78' }],
    ['wrong score scale', data => { data.assessments[0].scoreScale = 5 }],
    ['official assessment claim', data => { data.assessments[0].assessmentSource = 'official-certification' }],
    ['unknown rubric', data => { data.assessments[0].rubricId = 'unapproved' }],
    ['cross-learner assessment', data => { data.assessments[0].learnerId = 'DEMO_USER_010' }],
    ['duplicate event', data => { data.history.push(data.history[0]) }],
    ['unknown event type', data => { data.history[0].type = 'COURSE_CLICKED' }],
    ['unknown event entity', data => { data.history[0].entityId = 'missing-record' }],
    ['contradictory progress event', data => { data.history.find(item => item.type === 'COURSE_PROGRESS_UPDATED').progressPercent = 99 }],
    ['nonchronological history', data => { data.history.reverse() }],
    ['missing history event', data => { data.history.pop() }],
    ['duplicate award', data => { data.achievements.push(data.achievements[0]) }],
    ['unsupported award', data => { data.achievements[0].loId = 'course:demo-v2-web-react-state' }],
    ['early award', data => { data.achievements[0].awardedAt = '2026-09-01T00:00:00.000Z' }],
    ['missing certificate', data => { data.achievements[0].certificateId = 'certificate:missing' }],
    ['duplicate certificate', data => { data.certificates.push(data.certificates[0]) }],
    ['unearned certificate', data => { data.certificates[0].achievementId = 'achievement:missing' }],
    ['official certificate claim', data => { data.certificates[0].type = 'OFFICIAL_CERTIFICATE' }],
    ['external certificate URL', data => { data.certificates[0].url = 'https://example.invalid/certificate' }]
  ])('rejects %s without correcting source data', (label, mutate) => {
    const input = inputs()
    mutate(input.supplement)
    const before = structuredClone(input)
    expect(() => validateRichActivity(input)).toThrow()
    expect(input).toEqual(before)
  })

  it('rejects overlapping sessions even when each interval is individually valid', () => {
    const input = inputs()
    const records = input.supplement.sessions.filter(item => item.loId === 'course:17048547')
    records[1].startedAt = new Date(Date.parse(records[0].startedAt) + 60000).toISOString()
    records[1].endedAt = new Date(Date.parse(records[1].startedAt) + records[1].durationMinutes * 60000).toISOString()
    expect(() => validateRichActivity(input)).toThrow('sessions overlap')
  })

  it('rejects sessions after course completion or before course start', () => {
    for (const offset of [-86400000, 86400000]) {
      const input = inputs()
      const session = input.supplement.sessions.find(item => item.loId === 'course:17048547')
      session.startedAt = new Date(Date.parse(session.startedAt) + offset).toISOString()
      session.endedAt = new Date(Date.parse(session.endedAt) + offset).toISOString()
      expect(() => validateRichActivity(input)).toThrow(/Session precedes|Session follows/)
    }
  })

  it('does not expose missing supplemental records as a silent baseline-only success', () => {
    const input = inputs()
    expect(() => buildRichLearnerActivity({ ...input, learnerId: 'DEMO_USER_001', supplement: null })).toThrow()
    expect(() => buildMockLearnerContext({
      learnerId: 'DEMO_USER_001', ...input, learnerActivitySupplement: null
    })).toThrow()
  })
})
