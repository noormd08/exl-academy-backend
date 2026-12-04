const fs = require('node:fs')
const { buildMockLearnerContext } = require('../actions/mock-learner-context/service')
const learners = require('../mocks/learners.mock.json')
const learnerActivity = require('../mocks/learner-activity.mock.json')

// In-memory catalog subset: unit tests never require the Git-ignored local catalog.
const catalog = {
  courses: [
    {
      id: 'course:17048545',
      title: 'VILT A1 - Build Content Fragments',
      description: '',
      typeLabel: 'Course',
      extra: { labels: ['synthetic-test-metadata'] }
    },
    {
      id: 'course:17048547',
      title: 'VILT A2 - Build Content Fragments',
      description: 'Synthetic unit-test description',
      typeLabel: 'Course'
    },
    {
      id: 'course:16059668',
      title: 'Adobe Workfront Part 2 - 09OD',
      description: 'Synthetic unit-test description',
      typeLabel: 'Course'
    },
    {
      id: 'course:14812888',
      title: 'Learn Photoshop : Fundamentals for Getting Started',
      description: '',
      typeLabel: 'Course'
    }
  ],
  learningPrograms: [
    {
      id: 'learningProgram:170593',
      title: 'LP Build Content Fragments',
      description: 'Synthetic unit-test description',
      typeLabel: 'Learning program'
    }
  ]
}

function inputFor (learnerId = 'DEMO_USER_001') {
  return structuredClone({ learnerId, learners, learnerActivity, catalog })
}

describe('buildMockLearnerContext', () => {
  it('joins Developer activity and derives exact state IDs and per-type summaries', () => {
    const context = buildMockLearnerContext(inputFor())
    expect(context).toEqual({
      meta: { schemaVersion: 1, demoOnly: true, source: 'synthetic-demo' },
      learner: learners.learners[0],
      activity: {
        enrollments: [
          { ...learnerActivity.enrollments[0], type: 'course', catalogItem: catalog.courses[0] },
          { ...learnerActivity.enrollments[1], type: 'course', catalogItem: catalog.courses[1] },
          { ...learnerActivity.enrollments[2], type: 'learningProgram', catalogItem: catalog.learningPrograms[0] }
        ],
        enrolledIds: ['learningProgram:170593'],
        startedIds: ['course:17048545'],
        completedIds: ['course:17048547']
      },
      summary: {
        courses: { catalogTotal: 4, activityTotal: 2, enrolled: 0, started: 1, completed: 1 },
        learningPrograms: { catalogTotal: 1, activityTotal: 1, enrolled: 1, started: 0, completed: 0 },
        overall: { catalogTotal: 5, activityTotal: 3, enrolled: 1, started: 1, completed: 1 }
      },
      catalog
    })
  })

  it('returns a valid empty Business history without treating catalog entries as enrollments', () => {
    const context = buildMockLearnerContext(inputFor('DEMO_USER_002'))
    expect(context.learner).toEqual(learners.learners[1])
    expect(context.activity).toEqual({ enrollments: [], enrolledIds: [], startedIds: [], completedIds: [] })
    expect(context.summary).toEqual({
      courses: { catalogTotal: 4, activityTotal: 0, enrolled: 0, started: 0, completed: 0 },
      learningPrograms: { catalogTotal: 1, activityTotal: 0, enrolled: 0, started: 0, completed: 0 },
      overall: { catalogTotal: 5, activityTotal: 0, enrolled: 0, started: 0, completed: 0 }
    })
    expect(context.catalog).toEqual(catalog)
  })

  it('returns only the Manager completed Workfront course', () => {
    const context = buildMockLearnerContext(inputFor('DEMO_USER_003'))
    expect(context.learner).toEqual(learners.learners[2])
    expect(context.activity).toEqual({
      enrollments: [{ ...learnerActivity.enrollments[3], type: 'course', catalogItem: catalog.courses[2] }],
      enrolledIds: [],
      startedIds: [],
      completedIds: ['course:16059668']
    })
    expect(context.activity.enrollments[0].catalogItem.title).toMatch(/workfront/i)
    expect(context.summary).toEqual({
      courses: { catalogTotal: 4, activityTotal: 1, enrolled: 0, started: 0, completed: 1 },
      learningPrograms: { catalogTotal: 1, activityTotal: 0, enrolled: 0, started: 0, completed: 0 },
      overall: { catalogTotal: 5, activityTotal: 1, enrolled: 0, started: 0, completed: 1 }
    })
  })

  it.each(learners.learners.slice(3).map(learner => [learner.id]))('returns the exact %s profile with independent empty activity', learnerId => {
    const context = buildMockLearnerContext(inputFor(learnerId))
    expect(context.learner).toEqual(learners.learners.find(learner => learner.id === learnerId))
    expect(context.learner).not.toHaveProperty('skills')
    expect(context.activity).toEqual({ enrollments: [], enrolledIds: [], startedIds: [], completedIds: [] })
    expect(context.summary).toEqual({
      courses: { catalogTotal: 4, activityTotal: 0, enrolled: 0, started: 0, completed: 0 },
      learningPrograms: { catalogTotal: 1, activityTotal: 0, enrolled: 0, started: 0, completed: 0 },
      overall: { catalogTotal: 5, activityTotal: 0, enrolled: 0, started: 0, completed: 0 }
    })
    context.learner.interests.push('Changed output')
    context.activity.enrollments.push({ learnerId })
    const next = buildMockLearnerContext(inputFor(learnerId))
    expect(next.learner.interests).not.toContain('Changed output')
    expect(next.activity.enrollments).toEqual([])
  })

  it('retains explicit activity fields, blank descriptions and extra catalog metadata', () => {
    const input = inputFor()
    input.learnerActivity.enrollments[0].dateEnrolled = '2026-01-01T00:00:00.000Z'
    const context = buildMockLearnerContext(input)
    expect(context.activity.enrollments[0]).toMatchObject({
      dateEnrolled: '2026-01-01T00:00:00.000Z',
      catalogItem: { description: '', extra: { labels: ['synthetic-test-metadata'] } }
    })
    expect(context.catalog).toEqual(input.catalog)
  })

  it('does not invent skills when the synthetic profile omits them', () => {
    const input = inputFor()
    delete input.learners.learners[0].skills
    expect(buildMockLearnerContext(input).learner).not.toHaveProperty('skills')
  })

  it('is deterministic and detaches nested output from all input objects', () => {
    const input = inputFor()
    const before = structuredClone(input)
    const first = buildMockLearnerContext(input)
    expect(buildMockLearnerContext(input)).toEqual(first)
    expect(input).toEqual(before)
    first.learner.interests.push('Changed output')
    first.activity.enrollments[0].state = 'COMPLETED'
    first.activity.enrollments[0].catalogItem.extra.labels.push('Changed output')
    first.catalog.learningPrograms[0].description = 'Changed output'
    expect(input).toEqual(before)
  })

  it('does not read files or make network requests during construction', () => {
    const read = jest.spyOn(fs, 'readFileSync').mockImplementation(() => { throw new Error('Unexpected file read') })
    const fetch = jest.spyOn(global, 'fetch').mockImplementation(() => { throw new Error('Unexpected network request') })
    try {
      const context = buildMockLearnerContext(inputFor())
      expect(context.summary.overall.activityTotal).toBe(3)
      expect(read).not.toHaveBeenCalled()
      expect(fetch).not.toHaveBeenCalled()
    } finally {
      read.mockRestore()
      fetch.mockRestore()
    }
  })

  it.each(['DEMO_USER_000', 'DEMO_USER_011', 'DEMO_USER_999'])('rejects unknown %s instead of returning empty activity', learnerId => {
    expect(() => buildMockLearnerContext(inputFor(learnerId))).toThrow(`Unknown demo learner ID: ${learnerId}`)
  })

  it.each(['', ' ', 'DEMO_USER_04', '../mocks/learners.mock.json'])('rejects malformed learner ID %p', learnerId => {
    expect(() => buildMockLearnerContext(inputFor(learnerId))).toThrow('Missing or invalid learnerId')
  })

  it.each([undefined, null, [], 42])('rejects malformed input %p', input => {
    expect(() => buildMockLearnerContext(input)).toThrow('Input must be an object')
  })

  it.each([
    ['learnerId', undefined, /learnerId/],
    ['learners', undefined, /learners synthetic fixture must be an object/],
    ['learners', [], /learners synthetic fixture must be an object/],
    ['learnerActivity', undefined, /enrollments synthetic fixture must be an object/],
    ['learnerActivity', { ...learnerActivity, enrollments: {} }, /enrollments must be an array/],
    ['catalog', undefined, /catalog is invalid/],
    ['catalog', { courses: [] }, /catalog is invalid/],
    ['catalog', { courses: {}, learningPrograms: [] }, /catalog is invalid/]
  ])('rejects missing or malformed %s', (field, value, message) => {
    const input = inputFor()
    input[field] = value
    expect(() => buildMockLearnerContext(input)).toThrow(message)
  })

  it.each([
    ['schemaVersion', undefined, /schemaVersion/],
    ['schemaVersion', 2, /schemaVersion/],
    ['demoOnly', false, /demo-only/],
    ['source', 'live-data', /synthetic source/]
  ])('rejects invalid synthetic %s in either fixture', (field, value, message) => {
    for (const fixture of ['learners', 'learnerActivity']) {
      const input = inputFor()
      input[fixture][field] = value
      expect(() => buildMockLearnerContext(input)).toThrow(message)
    }
  })

  it('rejects duplicate profiles and duplicate learner/activity pairs', () => {
    const duplicateProfile = inputFor()
    duplicateProfile.learners.learners.push(duplicateProfile.learners.learners[0])
    expect(() => buildMockLearnerContext(duplicateProfile)).toThrow('Duplicate demo learner ID')
    const duplicateActivity = inputFor()
    duplicateActivity.learnerActivity.enrollments.push(duplicateActivity.learnerActivity.enrollments[0])
    expect(() => buildMockLearnerContext(duplicateActivity)).toThrow('Duplicate learner/learning-object activity')
  })

  it.each([
    ['state', 'PAUSED', /Unsupported enrollment state/],
    ['state', 'started', /Unsupported enrollment state/],
    ['progressPercent', '40', /finite number/],
    ['progressPercent', NaN, /finite number/],
    ['progressPercent', Infinity, /finite number/],
    ['progressPercent', -1, /finite number/],
    ['progressPercent', 101, /finite number/]
  ])('rejects invalid activity %s=%p', (field, value, message) => {
    const input = inputFor()
    input.learnerActivity.enrollments[0][field] = value
    expect(() => buildMockLearnerContext(input)).toThrow(message)
  })

  it.each([
    ['ENROLLED', 1],
    ['STARTED', 0],
    ['STARTED', 100],
    ['COMPLETED', 99]
  ])('rejects %s with inconsistent %i%% progress', (state, progressPercent) => {
    const input = inputFor()
    Object.assign(input.learnerActivity.enrollments[0], { state, progressPercent })
    expect(() => buildMockLearnerContext(input)).toThrow(`${state} progress`)
  })

  it('rejects a missing catalog reference with the unresolved ID', () => {
    const input = inputFor()
    input.catalog.courses = input.catalog.courses.filter(item => item.id !== 'course:17048545')
    expect(() => buildMockLearnerContext(input)).toThrow('course:17048545 was not found')
  })

  it.each(['courses', 'learningPrograms'])('rejects ambiguous catalog IDs in %s', collection => {
    const input = inputFor()
    input.catalog[collection].push({
      ...input.catalog.courses[0],
      typeLabel: collection === 'courses' ? 'Course' : 'Learning program'
    })
    expect(() => buildMockLearnerContext(input)).toThrow('ambiguous duplicate ID course:17048545')
  })

  it('rejects mismatched catalog labels, collection prefixes and explicit activity types', () => {
    const wrongLabel = inputFor()
    wrongLabel.catalog.courses[0].typeLabel = 'Learning program'
    expect(() => buildMockLearnerContext(wrongLabel)).toThrow('typeLabel must be Course')
    const wrongCollection = inputFor()
    const [course] = wrongCollection.catalog.courses.splice(0, 1)
    wrongCollection.catalog.learningPrograms.push({ ...course, typeLabel: 'Learning program' })
    expect(() => buildMockLearnerContext(wrongCollection)).toThrow('collection and ID prefix disagree')
    const wrongActivity = inputFor()
    wrongActivity.learnerActivity.enrollments[0].type = 'learningProgram'
    expect(() => buildMockLearnerContext(wrongActivity)).toThrow('Activity learning-object type disagrees')
  })

  it('rejects malformed profile, activity and catalog records explicitly', () => {
    const badProfile = inputFor()
    badProfile.learners.learners[0] = null
    expect(() => buildMockLearnerContext(badProfile)).toThrow('profile must be an object')
    const badActivity = inputFor()
    badActivity.learnerActivity.enrollments[0] = null
    expect(() => buildMockLearnerContext(badActivity)).toThrow('activity record must be an object')
    const badCatalog = inputFor()
    delete badCatalog.catalog.courses[0].description
    expect(() => buildMockLearnerContext(badCatalog)).toThrow('invalid learning item')
  })

  it('validates the entire supplied fixture even for the Business empty-history learner', () => {
    const invalid = inputFor('DEMO_USER_002')
    invalid.learnerActivity.enrollments[0].progressPercent = NaN
    expect(() => buildMockLearnerContext(invalid)).toThrow('finite number')
    const missing = inputFor('DEMO_USER_002')
    missing.learnerActivity.enrollments[0].loId = 'course:missing-demo-reference'
    expect(() => buildMockLearnerContext(missing)).toThrow('was not found')
  })
})
