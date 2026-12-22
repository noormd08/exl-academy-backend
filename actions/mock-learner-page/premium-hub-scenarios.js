const assert = require('node:assert/strict')
const scenarios = require('../../mocks/premium-hub.mock.json')
const { getMockLearnerContext } = require('../mock-learner-context/api')
const { buildMockLearnerContext } = require('../mock-learner-context/service')
const { loadRoleContext } = require('../mock-profile/context')
const { enrollmentKey, deriveProgramProgress } = require('../mock-learner-activity/validation')
const { projectLearnerCurriculum } = require('../mock-curriculum/service')
const {
  fields, NOTICE, COMPLETION_FROM_ENROLLMENT, validateStatusProgress
} = require('../mock-curriculum/validation')

const DEMO_IDS = [
  'DEMO_USER_001', 'DEMO_USER_011', 'DEMO_USER_012', 'DEMO_USER_013', 'DEMO_USER_014',
  'DEMO_USER_011_1', 'DEMO_USER_012_1', 'DEMO_USER_013_1', 'DEMO_USER_014_1'
]

function plainText (value) {
  assert.ok(typeof value === 'string' && value.trim() && value.length <= 2000 &&
    !/[<>]|https?:\/\/|access_token|cp_oauth_jwt|bearer\s/i.test(value), 'Invalid My Hub scenario text.')
}

function prepareScenario (scenario) {
  fields(scenario, ['learnerId', 'name', 'programId', 'weeks', 'courses', 'discussions', 'resources', 'sandbox'])
  plainText(scenario.name)
  let base
  if (scenario.learnerId === 'DEMO_USER_001') {
    const result = getMockLearnerContext(scenario.learnerId)
    assert.equal(result.statusCode, 200, 'Synthetic learner context unavailable.')
    base = { learnerContext: result.body, profileContext: null }
  } else base = loadRoleContext(scenario.learnerId)
  const original = base.learnerContext
  const enrollment = original.activity.enrollments.find(item =>
    item.loId === scenario.programId && item.type === 'learningProgram')
  assert.ok(enrollment, 'My Hub scenario must select an existing program enrollment.')
  assert.ok(Array.isArray(scenario.courses) && scenario.courses.length > 0, 'Missing explicit My Hub course activity.')
  assert.deepEqual(structuredClone(scenario.courses.map(item => item.loId)), structuredClone(enrollment.catalogItem.courseIds),
    'My Hub courses must preserve exact existing catalog program membership and order.')
  assert.ok(Array.isArray(scenario.weeks) && scenario.weeks.length > 0, 'Missing explicit My Hub weeks.')
  const records = new Map(original.activity.enrollments.map(item => [enrollmentKey(item.learnerId, item.loId), item]))
  for (const course of scenario.courses) {
    fields(course, ['loId', 'state', 'progressPercent', 'week', 'modules'])
    assert.ok(Number.isInteger(course.week) && course.week >= 1 && course.week <= scenario.weeks.length,
      'My Hub course references an unknown week.')
    assert.ok(Array.isArray(course.modules) && course.modules.length > 0, 'Missing explicit My Hub modules.')
    for (const module of course.modules) {
      fields(module, ['title', 'status', 'progressPercent', 'deliveryFormat'])
      plainText(module.title)
      plainText(module.deliveryFormat)
      assert.ok(module.status !== null && module.progressPercent !== null, 'My Hub practice progress must be explicit.')
      validateStatusProgress(module.status, module.progressPercent)
    }
    records.set(enrollmentKey(scenario.learnerId, course.loId), {
      learnerId: scenario.learnerId, loId: course.loId, state: course.state, progressPercent: course.progressPercent
    })
  }
  const derived = deriveProgramProgress(enrollment.catalogItem.courseIds, records, scenario.learnerId)
  records.set(enrollmentKey(scenario.learnerId, scenario.programId), {
    learnerId: scenario.learnerId, loId: scenario.programId, ...derived
  })
  const metadata = { schemaVersion: 1, demoOnly: true, source: 'synthetic-demo' }
  const learnerContext = buildMockLearnerContext({
    learnerId: scenario.learnerId,
    learners: { ...metadata, learners: [original.learner] },
    learnerActivity: { ...metadata, enrollments: [...records.values()] },
    catalog: original.catalog
  })
  learnerContext.learning = {
    ...original.learning,
    programs: original.learning.programs.map(program => program.loId !== scenario.programId ? program : {
      loId: scenario.programId,
      progressBasis: 'course-progress-mean-v1',
      courseIds: enrollment.catalogItem.courseIds,
      requiredCourseCount: scenario.courses.length,
      completedCourseCount: scenario.courses.filter(course => course.state === 'COMPLETED').length
    })
  }
  const instanceId = `programInstance:synthetic:premium:${scenario.learnerId}`
  const curriculumId = `curriculum:synthetic:premium:${scenario.learnerId}`
  const sections = scenario.weeks.map((week, index) => {
    fields(week, ['title', 'status', 'progressPercent'])
    const courses = scenario.courses.filter(course => course.week === index + 1)
    const progress = deriveProgramProgress(courses.map(course => course.loId), records, scenario.learnerId)
    assert.equal(week.status, COMPLETION_FROM_ENROLLMENT[progress.state], 'Week state contradicts its explicit course activity.')
    assert.equal(week.progressPercent, progress.progressPercent, 'Week progress contradicts its explicit course activity.')
    const sectionId = `section:synthetic:premium:${scenario.learnerId}:${index + 1}`
    return {
      id: sectionId, curriculumId, order: index + 1, ...week, source: 'synthetic-demo',
      lessons: courses.map(course => {
        const catalogItem = learnerContext.catalog.courses.find(item => item.id === course.loId)
        return {
          id: `item:synthetic:premium:${scenario.learnerId}:${scenario.courses.indexOf(course) + 1}`,
          sectionId, order: scenario.courses.indexOf(course) + 1, kind: 'course',
          title: catalogItem.title, description: catalogItem.description,
          durationMinutes: catalogItem.durationMinutes,
          status: COMPLETION_FROM_ENROLLMENT[course.state], progressPercent: course.progressPercent,
          learningObject: { kind: 'course', loId: course.loId, relation: 'identity' },
          source: 'synthetic-demo'
        }
      })
    }
  })
  assert.ok(Array.isArray(scenario.discussions) && scenario.discussions.length > 0, 'Missing My Hub discussions.')
  for (const discussion of scenario.discussions) {
    fields(discussion, ['subject', 'description', 'commentCount'])
    plainText(discussion.subject)
    plainText(discussion.description)
    assert.ok(Number.isSafeInteger(discussion.commentCount) && discussion.commentCount >= 0, 'Invalid discussion count.')
  }
  assert.ok(Array.isArray(scenario.resources) && scenario.resources.length > 0, 'Missing My Hub resources.')
  for (const resource of scenario.resources) {
    fields(resource, ['title', 'type', 'href', 'download'])
    plainText(resource.title)
    assert.ok(resource.type === 'TXT' && resource.download === true &&
      /^\/mocks\/premium-hub-[a-z-]+\.txt$/.test(resource.href), 'Only explicit local My Hub demo downloads are permitted.')
  }
  fields(scenario.sandbox, ['status', 'canAccess', 'href', 'title', 'description', 'ctaLabel'])
  for (const key of ['title', 'description', 'ctaLabel']) plainText(scenario.sandbox[key])
  const available = scenario.sandbox.status === 'available'
  assert.ok(['available', 'provisioning', 'denied'].includes(scenario.sandbox.status) &&
    scenario.sandbox.canAccess === available &&
    scenario.sandbox.href === (available ? '/drafts/premium-sandbox.html' : null),
  'Mock sandbox access may only open the unprotected local practice page.')
  return {
    learnerContext, profileContext: base.profileContext, scenario: structuredClone(scenario),
    instance: {
      id: instanceId, kind: 'synthetic-program-instance', learnerId: scenario.learnerId,
      enrollmentId: enrollmentKey(scenario.learnerId, scenario.programId),
      learningProgramId: scenario.programId, curriculumId, ...derived,
      progressBasis: 'course-progress-mean-v1', source: 'synthetic-demo'
    },
    curriculum: {
      id: curriculumId, programInstanceId: instanceId, title: enrollment.catalogItem.title,
      source: 'synthetic-demo', sections
    }
  }
}

function loadPremiumHubScenario (learnerId, fixture = scenarios) {
  if (!DEMO_IDS.includes(learnerId)) {
    const error = new Error('Unknown Premium My Hub demo learner.')
    error.status = 404
    throw error
  }
  assert.ok(fixture.schemaVersion === 1 && fixture.demoOnly === true && fixture.source === 'synthetic-demo',
    'My Hub scenarios must identify synthetic provenance.')
  assert.ok(Array.isArray(fixture.learners), 'Missing My Hub learner scenarios.')
  assert.deepEqual(structuredClone(fixture.learners.map(item => item.learnerId).sort()), structuredClone([...DEMO_IDS].sort()),
    'Each supported My Hub learner requires exactly one scenario.')
  assert.equal(new Set(fixture.learners.map(item => item.name)).size, DEMO_IDS.length, 'Mock learner names must be distinct.')
  const sources = fixture.learners.map(prepareScenario)
  const selected = sources.find(item => item.learnerContext.learner.id === learnerId)
  const dataset = {
    schemaVersion: 1, demoOnly: true, source: 'synthetic-demo',
    id: 'curriculumDataset:synthetic:premium', notice: NOTICE,
    asOf: selected.learnerContext.learning.asOf, learnerIds: DEMO_IDS,
    programInstances: sources.map(item => item.instance),
    curricula: sources.map(item => item.curriculum)
  }
  const outline = projectLearnerCurriculum({
    learnerContext: selected.learnerContext, dataset,
    learnerContexts: sources.map(item => item.learnerContext),
    selection: { instanceId: selected.instance.id }
  })
  outline.curriculum.sectionKind = 'week'
  for (const section of outline.curriculum.sections) {
    for (const course of section.lessons) {
      const source = selected.scenario.courses.find(item => item.loId === course.loId)
      course.modules = source.modules.map((module, index) => ({
        ...module, id: `module:synthetic:premium:${learnerId}:${source.loId}:${index + 1}`,
        description: 'Fictional local practice unit. Production course launch is not connected.',
        access: 'NOT_AVAILABLE', action: null
      }))
    }
  }
  return { learnerContext: selected.learnerContext, profileContext: selected.profileContext, scenario: selected.scenario, outline }
}

module.exports = { loadPremiumHubScenario }
