const fs = require('node:fs')
const dataset = require('../mocks/curriculum-program-instances.mock.json')
const { getMockLearnerContext } = require('../actions/mock-learner-context/api')
const { enrollmentKey } = require('../actions/mock-learner-activity/validation')
const {
  CurriculumValidationError, validateStatusProgress, validateCurriculumDataset,
  validateCurriculumCatalogReferences, validateCurriculumRelationships
} = require('../actions/mock-curriculum/validation')
const { projectLearnerCurriculum } = require('../actions/mock-curriculum/service')

const contexts = []
beforeAll(() => {
  for (const id of dataset.learnerIds) {
    const result = getMockLearnerContext(id)
    if (result.statusCode !== 200) throw new Error('Approved synthetic reference context is unavailable')
    contexts.push(result.body)
  }
})
afterEach(() => jest.restoreAllMocks())

const clone = () => structuredClone(dataset)
const contextFor = id => contexts.find(context => context.learner.id === id)
const instanceFor = id => dataset.programInstances.find(instance => instance.learnerId === id)
const firstItem = value => value.curricula[0].sections[0].lessons[0]
const project = (id = 'DEMO_USER_002', data = dataset, selection, references = contexts, selected = contextFor(id)) =>
  projectLearnerCurriculum({ learnerContext: selected, dataset: data, learnerContexts: references, ...(selection === undefined ? {} : { selection }) })

function anotherInstance (data) {
  const original = data.programInstances.find(item => item.learnerId === 'DEMO_USER_003')
  const instance = { ...original, id: `${original.id}-second`, curriculumId: `${original.curriculumId}-second` }
  const curriculum = structuredClone(data.curricula.find(item => item.id === original.curriculumId))
  curriculum.id = instance.curriculumId
  curriculum.programInstanceId = instance.id
  curriculum.title = 'Demo second synthetic instance curriculum'
  for (const section of curriculum.sections) {
    section.id += '-second'
    section.curriculumId = curriculum.id
    for (const item of section.lessons || []) {
      item.id += '-second'
      item.sectionId = section.id
    }
  }
  data.programInstances.push(instance)
  data.curricula.push(curriculum)
  return instance
}

function freeze (value) {
  if (value !== null && typeof value === 'object') {
    Object.values(value).forEach(freeze)
    Object.freeze(value)
  }
  return value
}

function synchronize (context, enrollments) {
  context.activity.enrollments = enrollments
  for (const [field, state] of [['enrolledIds', 'ENROLLED'], ['startedIds', 'STARTED'], ['completedIds', 'COMPLETED']]) {
    context.activity[field] = enrollments.filter(item => item.state === state).map(item => item.loId)
  }
  for (const [group, kind] of [['courses', 'course'], ['learningPrograms', 'learningProgram'], ['overall', null]]) {
    const items = enrollments.filter(item => kind === null || item.type === kind)
    Object.assign(context.summary[group], {
      activityTotal: items.length,
      enrolled: items.filter(item => item.state === 'ENROLLED').length,
      started: items.filter(item => item.state === 'STARTED').length,
      completed: items.filter(item => item.state === 'COMPLETED').length
    })
  }
  return context
}

describe('explicit synthetic curriculum source and existing enrollments', () => {
  it('validates every saved instance against actual current enrollment, membership and progress', () => {
    const before = structuredClone({ dataset, contexts })
    const validated = validateCurriculumRelationships({ dataset, learnerContexts: contexts })
    expect(validated).toEqual(dataset)
    expect(validated).not.toBe(dataset)
    expect(validated.programInstances).toHaveLength(9)
    expect(validated.curricula.flatMap(item => item.sections)).toHaveLength(36)
    expect(validated.curricula.flatMap(item => item.sections.flatMap(section => section.lessons || []))).toHaveLength(45)
    for (const instance of validated.programInstances) {
      const source = contextFor(instance.learnerId).activity.enrollments.find(item =>
        item.type === 'learningProgram' && item.loId === instance.learningProgramId)
      expect(instance.enrollmentId).toBe(enrollmentKey(source.learnerId, source.loId))
      expect(instance).toMatchObject({ state: source.state, progressPercent: source.progressPercent })
      expect(source).not.toHaveProperty('enrollmentId')
    }
    expect({ dataset, contexts }).toEqual(before)
  })

  it('resolves only explicit nine program and nine related course references with exact kinds', () => {
    const refs = validateCurriculumCatalogReferences(dataset, contexts[0].catalog)
    expect(refs.filter(item => item.kind === 'learningProgram')).toHaveLength(9)
    expect(refs.filter(item => item.kind === 'course')).toHaveLength(9)
    expect(new Set(refs.map(item => item.loId)).size).toBe(18)
    expect(dataset.programInstances.some(item => item.learningProgramId === 'learningProgram:170593')).toBe(false)
  })

  it.each([
    ['root', value => { delete value.schemaVersion }],
    ['instance', value => { delete value.programInstances[0].enrollmentId }],
    ['curriculum', value => { delete value.curricula[0].programInstanceId }],
    ['section', value => { delete value.curricula[0].sections[0].progressPercent }],
    ['item', value => { delete firstItem(value).progressPercent }]
  ])('rejects a missing required %s field without correcting input', (label, change) => {
    const value = clone()
    change(value)
    const before = structuredClone(value)
    expect(() => validateCurriculumDataset(value)).toThrow(CurriculumValidationError)
    expect(value).toEqual(before)
  })

  it.each([
    ['root', value => { value.endpoint = '/new-api' }],
    ['instance', value => { value.programInstances[0].cohortId = 'invented-cohort' }],
    ['curriculum', value => { value.curricula[0].weeks = [] }],
    ['section', value => { value.curricula[0].sections[0].courseIds = [] }],
    ['item', value => { firstItem(value).action = { href: '#', label: 'Fake' } }],
    ['reference', value => { firstItem(value).learningObject.title = 'Override' }]
  ])('rejects unknown %s fields', (label, change) => {
    const value = clone()
    change(value)
    expect(() => validateCurriculumDataset(value)).toThrow('unknown')
  })

  it.each([
    ['version', value => { value.schemaVersion = 2 }],
    ['demo flag', value => { value.demoOnly = false }],
    ['source', value => { value.source = 'alm' }],
    ['notice', value => { value.notice = 'Actual curriculum' }],
    ['root ID', value => { value.id = 'Title as identifier' }],
    ['instance ID', value => { value.programInstances[0].id = 'learningProgram:fake-instance' }],
    ['program prefix', value => { value.programInstances[0].learningProgramId = 'course:17048545' }],
    ['learner ID', value => { value.programInstances[0].learnerId = 'person' }],
    ['undeclared learner', value => { value.learnerIds.shift() }],
    ['enrollment ID', value => { value.programInstances[0].enrollmentId = 'invented-enrollment' }],
    ['record type', value => { value.curricula[0].sections[0] = null }],
    ['array type', value => { value.curricula[0].sections = {} }],
    ['item type', value => { firstItem(value).kind = 'unknown' }],
    ['title type', value => { firstItem(value).title = 15 }],
    ['title URL', value => { firstItem(value).title = 'https://example.invalid' }],
    ['missing synthetic section source', value => { value.curricula[0].sections[0].source = 'real' }],
    ['missing synthetic item source', value => { firstItem(value).source = 'real' }],
    ['instance null progress', value => { value.programInstances[0].progressPercent = null }],
    ['instance status type', value => { value.programInstances[0].state = { name: 'STARTED' } }],
    ['unknown access', value => { firstItem(value).access = 'UNAVAILABLE' }],
    ['invalid duration', value => { firstItem(value).durationMinutes = 1.5 }],
    ['invalid date format', value => { value.asOf = '2026-11-30' }],
    ['invalid calendar date', value => { value.asOf = '2026-11-31T23:59:59.000Z' }]
  ])('rejects invalid %s data', (label, change) => {
    const value = clone()
    change(value)
    expect(() => validateCurriculumDataset(value)).toThrow(CurriculumValidationError)
  })

  it.each([
    ['instance', value => { value.programInstances.push(structuredClone(value.programInstances[0])) }],
    ['curriculum', value => { value.curricula.push(structuredClone(value.curricula[0])) }],
    ['section', value => { value.curricula[0].sections[1].id = value.curricula[0].sections[0].id }],
    ['item', value => { value.curricula[0].sections[1].lessons[0].id = firstItem(value).id }],
    ['learner', value => { value.learnerIds.push(value.learnerIds[0]) }]
  ])('rejects duplicate %s identities', (label, change) => {
    const value = clone()
    change(value)
    expect(() => validateCurriculumDataset(value)).toThrow(CurriculumValidationError)
  })

  it.each([
    ['instance curriculum', value => { value.programInstances[0].curriculumId = 'curriculum:synthetic:missing' }],
    ['curriculum instance', value => { value.curricula[0].programInstanceId = 'programInstance:synthetic:missing' }],
    ['section curriculum', value => { value.curricula[0].sections[0].curriculumId = value.curricula[1].id }],
    ['item section', value => { firstItem(value).sectionId = value.curricula[0].sections[1].id }],
    ['circular parent', value => { firstItem(value).sectionId = firstItem(value).id }],
    ['removed parent', value => { value.curricula.shift() }]
  ])('rejects orphaned/incorrect %s relationships', (label, change) => {
    const value = clone()
    change(value)
    expect(() => validateCurriculumDataset(value)).toThrow(CurriculumValidationError)
  })

  it.each([-1, 0.5, '1', true, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])('rejects invalid order %p', order => {
    const value = clone()
    firstItem(value).order = order
    expect(() => validateCurriculumDataset(value)).toThrow('order')
  })

  it.each([
    ['section', value => { value.curricula[0].sections[1].order = 1 }],
    ['item', value => { value.curricula[0].sections[0].lessons[1].order = 1 }]
  ])('rejects duplicate %s positions within a parent', (label, change) => {
    const value = clone()
    change(value)
    expect(() => validateCurriculumDataset(value)).toThrow('Duplicate curriculum order')
  })

  it('rejects reversed source order rather than sorting or repairing it', () => {
    const value = clone()
    value.curricula[0].sections.reverse()
    expect(() => validateCurriculumDataset(value)).toThrow('source order')
  })

  it('rejects sparse/non-data collections and accessors without evaluating a supplied getter', () => {
    const sparse = clone()
    delete sparse.curricula[0].sections[0].lessons[0]
    expect(() => validateCurriculumDataset(sparse)).toThrow('dense')
    const value = clone()
    let reads = 0
    Object.defineProperty(value, 'id', { enumerable: true, get: () => { reads++; return dataset.id } })
    expect(() => validateCurriculumDataset(value)).toThrow('non-data')
    expect(reads).toBe(0)
  })
})

describe('source binding and explicit catalog references', () => {
  it.each([
    ['foreign enrollment', value => { value.programInstances[0].enrollmentId = value.programInstances[1].enrollmentId }],
    ['unenrolled program', value => {
      Object.assign(value.programInstances[0], {
        learningProgramId: 'learningProgram:demo-v2-marketo-journeys',
        enrollmentId: enrollmentKey('DEMO_USER_001', 'learningProgram:demo-v2-marketo-journeys')
      })
    }],
    ['foreign learner', value => {
      value.programInstances[0].learnerId = 'DEMO_USER_010'
      value.programInstances[0].enrollmentId = enrollmentKey('DEMO_USER_010', value.programInstances[0].learningProgramId)
    }],
    ['copied snapshot changed', value => { value.programInstances[0].progressPercent = 58 }],
    ['source snapshot date', value => { value.asOf = '2026-11-29T23:59:59.000Z' }],
    ['unknown source learner', value => { value.learnerIds.push('DEMO_USER_999') }],
    ['legacy unavailable membership', value => {
      Object.assign(value.programInstances[0], {
        learningProgramId: 'learningProgram:170593',
        enrollmentId: enrollmentKey('DEMO_USER_001', 'learningProgram:170593'),
        state: 'ENROLLED', progressPercent: 0, progressBasis: 'recorded-legacy'
      })
    }]
  ])('rejects %s without inventing source bindings', (label, change) => {
    const value = clone()
    change(value)
    const before = structuredClone(value)
    expect(() => validateCurriculumRelationships({ dataset: value, learnerContexts: contexts })).toThrow(CurriculumValidationError)
    expect(value).toEqual(before)
  })

  it('rejects source membership order that no longer matches the catalog', () => {
    const references = structuredClone(contexts)
    references[0].learning.programs[1].courseIds.reverse()
    expect(() => validateCurriculumRelationships({ dataset, learnerContexts: references })).toThrow('course order')
  })

  it('rejects a program masquerading as its own course member even with a matching mean', () => {
    const references = structuredClone(contexts)
    const context = references[0]
    const evidence = context.learning.programs[1]
    const program = context.catalog.learningPrograms.find(item => item.id === evidence.loId)
    program.courseIds = [program.id]
    Object.assign(evidence, { courseIds: [program.id], requiredCourseCount: 1, completedCourseCount: 0 })
    context.activity.enrollments.find(item => item.loId === program.id).catalogItem = structuredClone(program)
    expect(() => validateCurriculumRelationships({ dataset, learnerContexts: references })).toThrow('exact ID prefix')
  })

  it('rejects duplicate program evidence even when the duplicate is not selected', () => {
    const references = structuredClone(contexts)
    references[0].learning.programs.push(structuredClone(references[0].learning.programs[0]))
    expect(() => validateCurriculumRelationships({ dataset, learnerContexts: references })).toThrow('duplicate an enrollment')
  })

  it.each([
    ['unknown course', value => { firstItem(value).learningObject.loId = 'course:missing' }],
    ['incorrect kind', value => { firstItem(value).learningObject.kind = 'learningProgram' }],
    ['duplicate association', value => { value.curricula[0].sections[1].lessons[0].learningObject = structuredClone(firstItem(value).learningObject) }],
    ['false identity', value => { firstItem(value).learningObject.relation = 'identity' }]
  ])('rejects %s references', (label, change) => {
    const value = clone()
    change(value)
    expect(() => validateCurriculumCatalogReferences(value, contexts[0].catalog)).toThrow(CurriculumValidationError)
  })

  it('rejects an ambiguous referenced catalog ID', () => {
    const catalog = structuredClone(contexts[0].catalog)
    catalog.learningPrograms.push(structuredClone(catalog.courses.find(item => item.id === firstItem(dataset).learningObject.loId)))
    expect(() => validateCurriculumCatalogReferences(dataset, catalog)).toThrow('exactly once')
  })

  it('does not create enrollment or completion from a related catalog item', () => {
    const value = clone()
    const id = 'course:demo-v2-content-platforms-aep-foundations'
    firstItem(value).learningObject.loId = id
    expect(() => validateCurriculumRelationships({ dataset: value, learnerContexts: contexts })).not.toThrow()
    expect(contexts[0].activity.enrollments.some(item => item.loId === id)).toBe(false)
    expect(project('DEMO_USER_001', value, { instanceId: value.programInstances[0].id }).curriculum.sections[0].lessons[0])
      .toMatchObject({ loId: id, loRelation: 'related', status: 'COMPLETED', progressPercent: 100 })
  })

  it('permits whole-course identity only with matching catalog title and its own learner activity', () => {
    const value = clone()
    const item = firstItem(value)
    item.kind = 'course'
    item.learningObject.relation = 'identity'
    const course = contexts[0].catalog.courses.find(course => course.id === item.learningObject.loId)
    item.title = course.title
    item.durationMinutes = course.durationMinutes
    expect(() => validateCurriculumRelationships({ dataset: value, learnerContexts: contexts })).not.toThrow()
    item.status = 'IN_PROGRESS'
    item.progressPercent = 30
    expect(() => validateCurriculumRelationships({ dataset: value, learnerContexts: contexts })).toThrow('own matching')
  })

  it.each(['durationMinutes', 'description'])('rejects invented whole-course %s metadata', field => {
    const value = clone()
    const item = firstItem(value)
    const course = contexts[0].catalog.courses.find(record => record.id === item.learningObject.loId)
    Object.assign(item, {
      kind: 'course', title: course.title, durationMinutes: course.durationMinutes,
      learningObject: { kind: 'course', loId: course.id, relation: 'identity' }
    })
    item[field] = field === 'durationMinutes' ? 10 : 'Invented course description'
    expect(() => validateCurriculumCatalogReferences(value, contexts[0].catalog)).toThrow('actual catalog')
  })
})

describe('explicit nullable per-level completion and progress', () => {
  it.each([
    ['NOT_STARTED', 0], ['IN_PROGRESS', 0.001], ['IN_PROGRESS', 40], ['COMPLETED', 100],
    ['NOT_STARTED', null], ['IN_PROGRESS', null], ['COMPLETED', null], [null, null], [null, 0], [null, 100]
  ])('preserves supplied status %p and percentage %p', (status, progress) => {
    expect(validateStatusProgress(status, progress)).toEqual({ status, progressPercent: progress })
  })

  it.each([
    ['STARTED', 40], ['LOCKED', null], ['UNKNOWN', 0], [undefined, 0],
    ['NOT_STARTED', 40], ['IN_PROGRESS', 0], ['IN_PROGRESS', 100], ['COMPLETED', 99],
    [null, undefined], [null, '0'], [null, NaN], [null, Infinity], [null, -1], [null, 101]
  ])('rejects unsupported or contradictory status %p / progress %p', (status, progress) => {
    expect(() => validateStatusProgress(status, progress)).toThrow(CurriculumValidationError)
  })

  it('keeps completed/null distinct from explicit 100 and zero', () => {
    const result = project('DEMO_USER_004')
    const [complete, unknown] = result.curriculum.sections[0].lessons
    expect(complete.progressPercent).toBe(100)
    expect(unknown).toMatchObject({
      status: 'COMPLETED', sourceStatus: 'COMPLETED', progressPercent: null,
      progressEvidence: { basis: 'unavailable', sourceRecordId: null, ruleId: null, unknownReason: 'source_null' }
    })
    expect(project('DEMO_USER_003').context.progressPercent).toBe(0)
  })

  it('does not average children into parent progress or inherit program progress into items', () => {
    const value = clone()
    value.curricula[0].sections[1].lessons[1].progressPercent = 80
    const result = project('DEMO_USER_001', value, { instanceId: value.programInstances[0].id })
    expect(result.context.progressPercent).toBe(57.5)
    expect(result.context.progressEvidence).toMatchObject({ basis: 'approved-derived', ruleId: 'course-progress-mean-v1' })
    expect(result.curriculum.sections[1].progressPercent).toBe(35)
    expect(result.curriculum.sections[1].lessons.map(item => item.progressPercent)).toEqual([20, 80])
    expect(result.curriculum.sections[1].progressEvidence).toMatchObject({ basis: 'supplied', ruleId: null })
  })

  it('keeps access states separate from completion and never creates navigation', () => {
    const value = clone()
    firstItem(value).access = 'LOCKED'
    const result = project('DEMO_USER_001', value, { instanceId: value.programInstances[0].id })
    expect(result.curriculum.sections[0].lessons[0]).toMatchObject({
      status: 'COMPLETED', progressPercent: 100, access: 'LOCKED', sourceAccess: 'LOCKED', action: null
    })
    expect(result.context).toMatchObject({ startDate: null, endDate: null, action: null })
  })
})

describe('all-ten projection, exact selection and failure behavior', () => {
  it.each([
    ['DEMO_USER_001', 2, 1, 'unavailable', 'program_instance_selection_required', null],
    ['DEMO_USER_002', 1, 1, 'ready', null, 'programInstance:synthetic:DEMO_USER_002:marketo'],
    ['DEMO_USER_003', 1, 1, 'ready', null, 'programInstance:synthetic:DEMO_USER_003:workfront'],
    ['DEMO_USER_004', 1, 1, 'ready', null, 'programInstance:synthetic:DEMO_USER_004:python'],
    ['DEMO_USER_005', 1, 1, 'ready', null, 'programInstance:synthetic:DEMO_USER_005:figma'],
    ['DEMO_USER_006', 1, 1, 'ready', null, 'programInstance:synthetic:DEMO_USER_006:experience'],
    ['DEMO_USER_007', 1, 1, 'ready', null, 'programInstance:synthetic:DEMO_USER_007:agile'],
    ['DEMO_USER_008', 1, 1, 'ready', null, 'programInstance:synthetic:DEMO_USER_008:people'],
    ['DEMO_USER_009', 1, 1, 'ready', null, 'programInstance:synthetic:DEMO_USER_009:cloud'],
    ['DEMO_USER_010', 0, 0, 'empty', 'no_program_enrollment', null]
  ])('preserves exact %s enrollment/instance/default-result assignments', (id, enrollments, instances, status, reason, instanceId) => {
    const context = contextFor(id)
    expect(context.activity.enrollments.filter(item => item.type === 'learningProgram')).toHaveLength(enrollments)
    expect(dataset.programInstances.filter(item => item.learnerId === id)).toHaveLength(instances)
    const result = project(id)
    expect(result).toMatchObject({ schemaVersion: 1, demoOnly: true, source: 'synthetic-demo', status, reason })
    expect(result.context?.instanceId ?? null).toBe(instanceId)
    expect(Object.keys(result).sort()).toEqual([
      'binding', 'context', 'curriculum', 'demoOnly', 'heading', 'message', 'provenance', 'reason', 'schemaVersion', 'source', 'status'
    ])
    expect(JSON.stringify(result)).not.toMatch(/optionalPlan|planIndex|<div|cohortId/)
  })

  it.each([
    ['DEMO_USER_001', 'instanceId', 57.5],
    ['DEMO_USER_001', 'enrollmentId', 57.5],
    ['DEMO_USER_003', 'enrollmentId', 0],
    ['DEMO_USER_004', 'instanceId', 100]
  ])('returns only the exact %s selected %s', (id, selector, progress) => {
    const instance = instanceFor(id)
    const result = project(id, dataset, { [selector]: instance[selector === 'instanceId' ? 'id' : selector] })
    expect(result.status).toBe('ready')
    expect(result.context).toMatchObject({ kind: 'learningProgram', id: instance.learningProgramId, instanceId: instance.id, progressPercent: progress })
    expect(result.binding.enrollmentId).toBe(instance.enrollmentId)
    expect(result.curriculum).toMatchObject({ id: instance.curriculumId, instanceId: instance.id })
    expect(result.curriculum.sections).toHaveLength(4)
    for (const other of dataset.learnerIds.filter(value => value !== id)) {
      expect(JSON.stringify(result)).not.toContain(other)
    }
  })

  it('returns unavailable for the exact enrolled legacy program without fabricating an instance', () => {
    const result = project('DEMO_USER_001', dataset, { enrollmentId: enrollmentKey('DEMO_USER_001', 'learningProgram:170593') })
    expect(result).toMatchObject({
      status: 'unavailable', reason: 'program_membership_unavailable', curriculum: null,
      context: { id: 'learningProgram:170593', instanceId: null, progressPercent: 0 },
      binding: { enrollmentId: 'DEMO_USER_001/learningProgram:170593', instanceId: null }
    })
  })

  it('preserves multiple synthetic instances of a real enrollment without an arbitrary default', () => {
    const value = clone()
    const second = anotherInstance(value)
    expect(() => validateCurriculumRelationships({ dataset: value, learnerContexts: contexts })).not.toThrow()
    expect(project('DEMO_USER_003', value)).toMatchObject({ status: 'unavailable', reason: 'program_instance_selection_required' })
    expect(project('DEMO_USER_003', value, { enrollmentId: second.enrollmentId })).toMatchObject({
      status: 'unavailable', reason: 'program_instance_selection_required'
    })
    expect(project('DEMO_USER_003', value, { instanceId: second.id }).curriculum.id).toBe(second.curriculumId)
    expect(contextFor('DEMO_USER_003').activity.enrollments.filter(item => item.type === 'learningProgram')).toHaveLength(1)
  })

  it.each([
    { instanceId: 'programInstance:synthetic:missing' },
    { instanceId: 'programInstance:synthetic:DEMO_USER_002:marketo' },
    { enrollmentId: 'DEMO_USER_002/learningProgram:demo-v2-marketo-journeys' },
    { enrollmentId: 'DEMO_USER_001/learningProgram:missing' },
    { instanceId: '' }, {}, null, { instanceId: 'one', enrollmentId: 'two' }, { learningProgramId: 'learningProgram:demo-v2-web' }
  ])('rejects invalid/cross-learner selection %p', selection => {
    expect(() => project('DEMO_USER_001', dataset, selection)).toThrow(CurriculumValidationError)
  })

  it('returns a truthful known-empty curriculum independently of program progress', () => {
    const value = clone()
    value.curricula[1].sections = []
    const result = project('DEMO_USER_002', value)
    expect(result).toMatchObject({ status: 'empty', reason: 'no_curriculum_sections', context: { progressPercent: 77.5 } })
    expect(result.curriculum).toMatchObject({ title: value.curricula[1].title, sections: [] })
  })

  it('does not convert an unavailable assignment into a known-empty curriculum', () => {
    const value = clone()
    value.programInstances.splice(1, 1)
    value.curricula.splice(1, 1)
    expect(project('DEMO_USER_002', value)).toMatchObject({
      status: 'unavailable', reason: 'curriculum_assignment_unavailable', curriculum: null,
      context: { instanceId: null, progressPercent: 77.5 }
    })
  })

  it('rejects an unknown learner even when its controlled context is structurally valid', () => {
    const unknown = synchronize(structuredClone(contextFor('DEMO_USER_010')), [])
    unknown.learner.id = 'DEMO_USER_999'
    unknown.learning.programs = []
    expect(() => project('DEMO_USER_999', dataset, undefined, contexts, unknown)).toThrow('Unknown learner')
  })

  it('rejects mismatched selected source context and malformed global reference input', () => {
    const stale = structuredClone(contextFor('DEMO_USER_002'))
    stale.learner.jobRole = 'Changed role'
    expect(() => project('DEMO_USER_002', dataset, undefined, contexts, stale)).toThrow('reference context')
    expect(() => project('DEMO_USER_002', dataset, undefined, [contexts[0], contexts[0]])).toThrow('Duplicate learner')
    expect(() => project('DEMO_USER_002', dataset, undefined, [])).toThrow('reference context')
  })

  it('rejects invalid data belonging to another learner before returning any selected curriculum', () => {
    const value = clone()
    value.programInstances[8].progressPercent = 61
    expect(() => project('DEMO_USER_002', value)).toThrow('exact existing enrollment snapshot')
    expect(() => project('DEMO_USER_002', null)).toThrow(CurriculumValidationError)
  })

  it('preserves source positions, titles and instance-array order without alphabetical sorting', () => {
    const value = clone()
    value.programInstances.reverse()
    value.curricula[1].sections.forEach((section, index) => { section.order = 1 + index * 2 })
    value.curricula[1].sections[0].title = 'Z supplied first'
    value.curricula[1].sections[1].title = 'A supplied second'
    value.curricula[1].sections[1].lessons[0].order = 2
    value.curricula[1].sections[1].lessons[1].order = 5
    expect(validateCurriculumDataset(value).programInstances.map(item => item.id)).toEqual(value.programInstances.map(item => item.id))
    const result = project('DEMO_USER_002', value)
    expect(result.curriculum.sections.map(item => item.order)).toEqual([1, 3, 5, 7])
    expect(result.curriculum.sections.map(item => item.title).slice(0, 2)).toEqual(['Z supplied first', 'A supplied second'])
    expect(result.curriculum.sections[1].lessons.map(item => item.order)).toEqual([2, 5])
  })

  it('keeps unknown children distinct from known empty children', () => {
    expect(project('DEMO_USER_008').curriculum.sections[3].lessons).toBeNull()
    expect(project('DEMO_USER_002').curriculum.sections[3].lessons).toEqual([])
  })

  it('is deterministic, detached and I/O-free with frozen explicit inputs', () => {
    const value = freeze(clone())
    const references = freeze(structuredClone(contexts))
    const selected = references[1]
    const input = freeze({ learnerContext: selected, dataset: value, learnerContexts: references })
    const read = jest.spyOn(fs, 'readFileSync').mockImplementation(() => { throw new Error('No curriculum file reads') })
    const write = jest.spyOn(fs, 'writeFileSync').mockImplementation(() => { throw new Error('No curriculum file writes') })
    const fetch = jest.spyOn(global, 'fetch').mockImplementation(() => { throw new Error('No curriculum network requests') })
    const random = jest.spyOn(Math, 'random').mockImplementation(() => { throw new Error('No curriculum randomness') })
    const clock = jest.spyOn(Date, 'now').mockReturnValue(0)
    const first = projectLearnerCurriculum(input)
    clock.mockReturnValue(4102444800000)
    const second = projectLearnerCurriculum(input)
    expect(JSON.stringify(second)).toBe(JSON.stringify(first))
    first.curriculum.sections[0].lessons[0].title = 'Changed output only'
    expect(projectLearnerCurriculum(input)).toEqual(second)
    expect(read).not.toHaveBeenCalled()
    expect(write).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
    expect(random).not.toHaveBeenCalled()
  })
})
