const { readFileSync } = require('node:fs')
const path = require('node:path')
const profiles = require('../mocks/learners.mock.json')
const activity = require('../mocks/learner-activity.mock.json')
const { parseCatalog } = require('../scripts/mock-for-you')
const { validateFixtures, validateCatalogReferences } = require('../actions/mock-learner-context/validation')

function readLocalCatalog (read = readFileSync) {
  let source
  try {
    source = read(path.join(__dirname, '../scripts/for-you-catalog.json'), 'utf8')
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    console.warn('[learner-mocks] Local for-you-catalog.json is missing; only catalog-reference checks are skipped.')
    return undefined
  }
  return JSON.parse(source)
}

function withEnrollment (changes) {
  return {
    ...activity,
    enrollments: [{ ...activity.enrollments[0], ...changes }, ...activity.enrollments.slice(1)]
  }
}

const catalog = readLocalCatalog()
const describeCatalog = catalog === undefined ? describe.skip : describe

describe('synthetic learner fixture integrity', () => {
  it('accepts the fixture datasets without changing them', () => {
    const before = JSON.stringify({ profiles, activity })
    expect(() => validateFixtures(profiles, activity)).not.toThrow()
    expect(JSON.stringify({ profiles, activity })).toBe(before)
  })

  it.each([
    ['schemaVersion', 2, /schemaVersion/],
    ['demoOnly', false, /demo-only/],
    ['source', 'alm-capture', /synthetic source/]
  ])('rejects invalid %s metadata in either fixture', (field, value, message) => {
    expect(() => validateFixtures({ ...profiles, [field]: value }, activity)).toThrow(message)
    expect(() => validateFixtures(profiles, { ...activity, [field]: value })).toThrow(message)
  })

  it('rejects duplicate demo learner IDs', () => {
    const duplicate = { ...profiles, learners: [...profiles.learners, profiles.learners[0]] }
    expect(() => validateFixtures(duplicate, activity)).toThrow('Duplicate demo learner ID')
  })

  it('rejects activity for a learner absent from the profile roster', () => {
    expect(() => validateFixtures(profiles, withEnrollment({ learnerId: 'DEMO_USER_999' })))
      .toThrow('unknown demo learner')
  })

  it('rejects duplicate learner/learning-object pairs', () => {
    const duplicate = { ...activity, enrollments: [...activity.enrollments, activity.enrollments[0]] }
    expect(() => validateFixtures(profiles, duplicate)).toThrow('Duplicate learner/learning-object activity')
  })

  it('allows different demo learners to reference the same learning object', () => {
    const shared = {
      ...activity,
      enrollments: [...activity.enrollments, { ...activity.enrollments[0], learnerId: 'DEMO_USER_003' }]
    }
    expect(() => validateFixtures(profiles, shared)).not.toThrow()
  })

  it.each(['17048545', 'learningprogram:170593'])('rejects an invalid ID prefix: %s', loId => {
    expect(() => validateFixtures(profiles, withEnrollment({ loId }))).toThrow('ID prefix')
  })

  it.each(['PAUSED', 'started', null])('rejects unsupported enrollment state %p', state => {
    expect(() => validateFixtures(profiles, withEnrollment({ state }))).toThrow('Unsupported enrollment state')
  })

  it.each([-1, 101, NaN, Infinity, -Infinity, '40', null])('rejects invalid progress %p', progressPercent => {
    expect(() => validateFixtures(profiles, withEnrollment({ progressPercent }))).toThrow('finite number')
  })

  it.each([
    ['ENROLLED', 1],
    ['ENROLLED', 100],
    ['STARTED', 0],
    ['STARTED', 100],
    ['COMPLETED', 0],
    ['COMPLETED', 99]
  ])('rejects %s with %i%% progress without correcting it', (state, progressPercent) => {
    const invalid = withEnrollment({ state, progressPercent })
    expect(() => validateFixtures(profiles, invalid)).toThrow(`${state} progress`)
    expect(invalid.enrollments[0]).toMatchObject({ state, progressPercent })
  })

  it.each([0.01, 99.99])('accepts strictly partial STARTED progress %p', progressPercent => {
    expect(() => validateFixtures(profiles, withEnrollment({ progressPercent }))).not.toThrow()
  })

  it('skips catalog joins only for a missing file, not unreadable or malformed content', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      expect(readLocalCatalog(() => { throw Object.assign(new Error('missing'), { code: 'ENOENT' }) }))
        .toBeUndefined()
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('only catalog-reference checks are skipped'))
      expect(() => readLocalCatalog(() => { throw Object.assign(new Error('unreadable'), { code: 'EACCES' }) }))
        .toThrow('unreadable')
      expect(() => readLocalCatalog(() => '{')).toThrow(SyntaxError)
    } finally {
      warn.mockRestore()
    }
  })
})

describe('requested fictional demo scenarios', () => {
  it('preserves the original three profiles, including all interests and simulated skills', () => {
    expect(profiles.learners.slice(0, 3)).toEqual([
      {
        id: 'DEMO_USER_001', personaId: 'developer', jobRole: 'Developer',
        interests: ['AEM', 'content fragments', 'AEP', 'experience platform'], skills: ['AEM']
      },
      {
        id: 'DEMO_USER_002', personaId: 'business', jobRole: 'Business',
        interests: ['Marketo', 'journeys', 'campaigns'], skills: ['Marketo']
      },
      {
        id: 'DEMO_USER_003', personaId: 'manager', jobRole: 'Manager',
        interests: ['Workfront', 'proof'], skills: ['Workfront']
      }
    ])
  })

  it('defines exactly ten unique demo IDs with valid profiles and no copied catalog or activity fields', () => {
    const ids = profiles.learners.map(learner => learner.id)
    expect(ids).toEqual(Array.from({ length: 10 }, (_, index) => `DEMO_USER_${String(index + 1).padStart(3, '0')}`))
    expect(new Set(ids).size).toBe(10)
    expect(() => validateFixtures(profiles, activity)).not.toThrow()
    for (const learner of profiles.learners) {
      expect(Object.keys(learner).sort()).toEqual([
        'id', 'interests', 'jobRole', 'personaId', ...(learner.skills === undefined ? [] : ['skills'])
      ])
    }
    for (const enrollment of activity.enrollments) {
      expect(Object.keys(enrollment).sort()).toEqual(['learnerId', 'loId', 'progressPercent', 'state'])
    }
  })

  it.each([
    ['DEMO_USER_004', 'data-scientist', 'Data Scientist', ['Python', 'SQL', 'Machine Learning']],
    ['DEMO_USER_005', 'ux-designer', 'UX Designer', ['UX', 'Figma', 'Accessibility']],
    ['DEMO_USER_006', 'marketing-specialist', 'Marketing Specialist', ['Marketing', 'Adobe Experience Cloud']],
    ['DEMO_USER_007', 'project-manager', 'Project Manager', ['Agile', 'Scrum', 'Project Delivery']],
    ['DEMO_USER_008', 'hr-professional', 'HR Professional', ['Talent Development', 'People Analytics']],
    ['DEMO_USER_009', 'cloud-engineer', 'Cloud Engineer', ['AWS', 'Azure', 'DevOps']],
    ['DEMO_USER_010', 'new-joiner', 'New Joiner', ['Onboarding', 'Foundational Learning']]
  ])('adds the fictional %s profile without inventing skills or activity', (id, personaId, jobRole, interests) => {
    expect(profiles.learners.find(learner => learner.id === id)).toEqual({ id, personaId, jobRole, interests })
    expect(activity.enrollments.filter(item => item.learnerId === id)).toEqual([])
  })

  it('gives Developer two explicit course statuses and one not-started program', () => {
    expect(activity.enrollments.filter(item => item.learnerId === 'DEMO_USER_001')).toEqual([
      { learnerId: 'DEMO_USER_001', loId: 'course:17048545', state: 'STARTED', progressPercent: 40 },
      { learnerId: 'DEMO_USER_001', loId: 'course:17048547', state: 'COMPLETED', progressPercent: 100 },
      { learnerId: 'DEMO_USER_001', loId: 'learningProgram:170593', state: 'ENROLLED', progressPercent: 0 }
    ])
  })

  it('accepts Business with an intentionally empty learning history', () => {
    expect(profiles.learners.find(learner => learner.id === 'DEMO_USER_002')).toMatchObject({ personaId: 'business' })
    expect(activity.enrollments.filter(item => item.learnerId === 'DEMO_USER_002')).toEqual([])
    expect(() => validateFixtures(profiles, { ...activity, enrollments: [] })).not.toThrow()
  })

  it('gives Manager one completed course and no in-progress activity', () => {
    expect(activity.enrollments.filter(item => item.learnerId === 'DEMO_USER_003')).toEqual([
      { learnerId: 'DEMO_USER_003', loId: 'course:16059668', state: 'COMPLETED', progressPercent: 100 }
    ])
  })
})

describeCatalog('local catalog references', () => {
  it('resolves every activity ID exactly once with the correct collection prefix', () => {
    expect(() => validateCatalogReferences(catalog, activity)).not.toThrow()
  })

  it('references three courses and one program, including the Manager Workfront course', () => {
    const items = parseCatalog(JSON.stringify(catalog))
    const referenced = activity.enrollments.map(({ loId }) => items.find(item => item.id === loId))
    expect(referenced.filter(item => item.typeLabel === 'Course')).toHaveLength(3)
    expect(referenced.filter(item => item.typeLabel === 'Learning program')).toHaveLength(1)
    const manager = activity.enrollments.find(item => item.learnerId === 'DEMO_USER_003')
    expect(items.find(item => item.id === manager.loId).title).toMatch(/workfront/i)
  })

  it('rejects learning-object IDs absent from the existing catalog', () => {
    expect(() => validateCatalogReferences(catalog, withEnrollment({ loId: 'course:missing-demo-reference' })))
      .toThrow('exactly one catalog item')
  })

  it.each(['courses', 'learningPrograms'])('rejects duplicate catalog IDs within or across %s', collection => {
    const duplicate = structuredClone(catalog)
    duplicate[collection].push({
      ...catalog.courses.find(item => item.id === activity.enrollments[0].loId),
      typeLabel: collection === 'courses' ? 'Course' : 'Learning program'
    })
    expect(() => validateCatalogReferences(duplicate, activity)).toThrow('invalid learning item')
  })

  it.each([
    ['course:17048545', 'courses', 'learningPrograms', 'Learning program'],
    ['learningProgram:170593', 'learningPrograms', 'courses', 'Course']
  ])('rejects %s placed in the wrong catalog collection', (id, from, to, typeLabel) => {
    const wrongType = structuredClone(catalog)
    const index = wrongType[from].findIndex(item => item.id === id)
    const [item] = wrongType[from].splice(index, 1)
    wrongType[to].push({ ...item, typeLabel })
    expect(() => validateCatalogReferences(wrongType, activity)).toThrow('collection and ID prefix disagree')
  })
})
