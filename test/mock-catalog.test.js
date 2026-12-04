const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const catalog = require('../mocks/for-you-catalog.v2.mock.json')
const activity = require('../mocks/learner-activity.mock.json')
const { validateCatalogReferences } = require('../actions/mock-learner-context/validation')
const {
  validateExpandedCatalog, CATEGORY_COUNTS, FORMATS, BASELINE_SHA256
} = require('../actions/mock-catalog/validation')
const { generateExpandedCatalog, writeCatalogAtomically } = require('../scripts/generate-mock-catalog')
const { CURRICULUM, LESSON_TYPES } = require('../scripts/mock-catalog-content')

const originalPath = path.join(__dirname, '../scripts/for-you-catalog.json')
const fixturePath = path.join(__dirname, '../mocks/for-you-catalog.v2.mock.json')
const originalSubset = { courses: catalog.courses.slice(0, 19), learningPrograms: catalog.learningPrograms.slice(0, 9) }
let originalSource
try {
  originalSource = fs.readFileSync(originalPath, 'utf8')
} catch (error) {
  if (error.code !== 'ENOENT') throw error
  console.warn('[mock-catalog] Original local catalog absent; only direct source equality tests are skipped.')
}
const describeOriginal = originalSource === undefined ? describe.skip : describe
const clone = () => structuredClone(catalog)

describe('versioned expanded mock catalog', () => {
  it('contains exactly 300 courses and 30 programs, including exactly 281 and 21 new records', () => {
    const result = validateExpandedCatalog(catalog)
    expect(result).toMatchObject({ courses: 300, learningPrograms: 30, additionalCourses: 281, additionalPrograms: 21 })
    expect(catalog.courses.filter(course => course.source === 'synthetic-demo')).toHaveLength(281)
    expect(catalog.learningPrograms.filter(program => program.source === 'synthetic-demo')).toHaveLength(21)
    expect(new Set([...catalog.courses, ...catalog.learningPrograms].map(item => item.id)).size).toBe(330)
  })

  it('preserves the approved embedded baseline even without the ignored source file', () => {
    expect(createHash('sha256').update(`${JSON.stringify(originalSubset, null, 2)}\n`).digest('hex')).toBe(BASELINE_SHA256)
    expect(Object.keys(originalSubset.courses[0])).toEqual(['id', 'title', 'description', 'typeLabel'])
    expect(originalSubset.courses.every(course => !Object.hasOwn(course, 'category'))).toBe(true)
    expect(originalSubset.learningPrograms.every(program => !Object.hasOwn(program, 'courseIds'))).toBe(true)
  })

  it('keeps actual category allocations explicit instead of classifying preserved records', () => {
    expect(validateExpandedCatalog(catalog).categories).toEqual({
      ...CATEGORY_COUNTS, 'Uncategorized (preserved)': 19
    })
    expect(Object.values(CATEGORY_COUNTS).reduce((sum, count) => sum + count, 0)).toBe(281)
  })

  it('uses meaningful unique descriptions and titles, all difficulties and all delivery formats', () => {
    const courses = catalog.courses.slice(19)
    expect(new Set(courses.map(course => course.title.toLowerCase())).size).toBe(281)
    expect(new Set(courses.map(course => course.description)).size).toBe(281)
    expect(courses.every(course => course.description.length >= 100 && !/\s\d+$/.test(course.title))).toBe(true)
    expect(new Set(courses.map(course => course.difficulty))).toEqual(new Set(['Beginner', 'Intermediate', 'Advanced']))
    expect(new Set(courses.map(course => course.deliveryFormat))).toEqual(new Set(FORMATS))
    for (const track of CURRICULUM) {
      for (const row of track.lessons.trim().split('\n')) {
        const [key, , kind] = row.split('|')
        const course = courses.find(item => item.id === `course:demo-v2-${track.key}-${key}`)
        expect(course).toMatchObject({
          durationMinutes: LESSON_TYPES[kind].durationMinutes,
          difficulty: LESSON_TYPES[kind].difficulty,
          deliveryFormat: LESSON_TYPES[kind].deliveryFormat
        })
      }
    }
  })

  it('retains existing activity joins and never interprets program membership as enrollment', () => {
    const byId = validateCatalogReferences(catalog, activity)
    expect(activity.enrollments.map(item => byId.get(item.loId).item.id)).toEqual(activity.enrollments.map(item => item.loId))
    expect(activity.enrollments).toHaveLength(4)
    expect(catalog.courses.slice(19).every(course => !Object.hasOwn(course, 'progressPercent'))).toBe(true)
  })

  it('stores explicit self-contained six-course sequences with correct estimated durations', () => {
    const byId = new Map(catalog.courses.map(course => [course.id, course]))
    expect(validateExpandedCatalog(catalog).programCourseReferences).toBe(126)
    for (const program of catalog.learningPrograms.slice(9)) {
      expect(program.courseIds).toHaveLength(6)
      expect(new Set(program.courseIds).size).toBe(6)
      expect(program.durationMinutes).toBe(program.courseIds.reduce((sum, id) => sum + byId.get(id).durationMinutes, 0))
      expect(program.courseIds.every(id => byId.has(id))).toBe(true)
    }
  })

  it('reproduces the committed fixture byte for byte without mutating generation inputs', () => {
    const input = structuredClone(originalSubset)
    const before = JSON.stringify(input)
    const first = `${JSON.stringify(generateExpandedCatalog(input), null, 2)}\n`
    const second = `${JSON.stringify(generateExpandedCatalog(input), null, 2)}\n`
    expect(first).toBe(second)
    expect(first).toBe(fs.readFileSync(fixturePath, 'utf8'))
    expect(JSON.stringify(input)).toBe(before)
    expect(validateExpandedCatalog(catalog)).toEqual(validateExpandedCatalog(catalog))
    expect(Buffer.byteLength(first)).toBeLessThan(1024 * 1024)
  })

  it.each([
    ['DEMO_USER_001', [/\bAEM\b/i, /content management|content lifecycle/i, /React/i, /JavaScript/i, /Adobe Experience Platform/i]],
    ['DEMO_USER_002', [/business analysis/i, /Marketo/i, /journey/i, /campaign/i, /analytics/i]],
    ['DEMO_USER_003', [/leadership/i, /Workfront/i, /collaboration/i, /proofing/i]],
    ['DEMO_USER_004', [/Python/i, /\bSQL\b/i, /statistic/i, /machine learning/i, /data engineering/i]],
    ['DEMO_USER_005', [/\bUX\b/i, /Figma/i, /accessibility/i, /design.system/i, /usability/i]],
    ['DEMO_USER_006', [/marketing strategy/i, /campaign/i, /Adobe Experience Cloud/i]],
    ['DEMO_USER_007', [/Agile/i, /Scrum/i, /project delivery/i, /risk/i, /stakeholder/i]],
    ['DEMO_USER_008', [/talent development/i, /people analytics/i, /HR operations/i]],
    ['DEMO_USER_009', [/\bAWS\b/i, /Azure/i, /cloud architecture/i, /DevOps/i, /infrastructure/i]],
    ['DEMO_USER_010', [/onboarding/i, /foundation|fundamental/i, /workplace/i, /professional development/i]]
  ])('covers every requested subject area for %s without changing that learner', (id, subjects) => {
    const searchable = catalog.courses.slice(19).map(course =>
      [course.title, course.description, course.subcategory, ...course.skills].join(' '))
    for (const subject of subjects) expect(searchable.some(text => subject.test(text))).toBe(true)
  })
})

describe('strict expanded catalog rejection', () => {
  it.each([
    ['schema version', value => { value.schemaVersion = 2 }],
    ['catalog version', value => { value.catalogVersion = 1 }],
    ['demo marker', value => { value.demoOnly = false }],
    ['source marker', value => { value.source = 'official-catalog' }],
    ['provenance notice', value => { value.notice = '' }],
    ['baseline marker', value => { value.baselineSha256 = 'changed' }],
    ['course count', value => { value.courses.pop() }],
    ['program count', value => { value.learningPrograms.pop() }],
    ['original course', value => { value.courses[0].description = 'Changed original description' }],
    ['original program', value => { value.learningPrograms[0].courseIds = [] }],
    ['duplicate course ID', value => { value.courses[19].id = value.courses[0].id }],
    ['duplicate program ID', value => { value.learningPrograms[9].id = value.learningPrograms[0].id }],
    ['conflicting namespace', value => { value.courses[19].id = value.learningPrograms[0].id }],
    ['wrong prefix', value => { value.courses[19].id = 'learningProgram:demo-v2-wrong' }],
    ['duplicate title', value => { value.courses[20].title = value.courses[19].title.toUpperCase() }],
    ['short description', value => { value.courses[19].description = 'Generic course' }],
    ['repeated description', value => { value.courses[20].description = value.courses[19].description }],
    ['unknown category', value => { value.courses[19].category = 'Other' }],
    ['wrong allocation', value => { value.courses[19].category = 'Business' }],
    ['blank subcategory', value => { value.courses[19].subcategory = '' }],
    ['invalid difficulty', value => { value.courses[19].difficulty = 'Expert' }],
    ['empty skills', value => { value.courses[19].skills = [] }],
    ['blank skill', value => { value.courses[19].skills = [''] }],
    ['duplicate skill', value => { value.courses[19].skills = ['React', 'React'] }],
    ['real instructor', value => { value.courses[19].instructor = 'Named instructor' }],
    ['thumbnail URL', value => { value.courses[19].thumbnail = 'https://example.invalid/course.png' }],
    ['invented course URL', value => { value.courses[19].url = 'https://example.invalid/course' }],
    ['embedded HTML', value => { value.courses[19].description = '<strong>Unsupported markup</strong>' }],
    ['URL in skill', value => { value.courses[19].skills = ['https://example.invalid/skill'] }],
    ['implicit availability', value => { delete value.courses[19].published }],
    ['unknown format', value => { value.courses[19].deliveryFormat = 'Unspecified' }],
    ['learner progress', value => { value.courses[19].progressPercent = 40 }],
    ['missing prerequisite', value => { value.courses[19].prerequisites = ['course:missing-demo-reference'] }],
    ['program prerequisite', value => { value.courses[19].prerequisites = [value.learningPrograms[0].id] }],
    ['duplicate prerequisite', value => { value.courses[20].prerequisites.push(value.courses[19].id) }],
    ['self prerequisite', value => { value.courses[19].prerequisites = [value.courses[19].id] }],
    ['missing program course', value => { value.learningPrograms[9].courseIds[0] = 'course:missing-demo-reference' }],
    ['program as a course', value => { value.learningPrograms[9].courseIds[0] = value.learningPrograms[0].id }],
    ['duplicate program course', value => { value.learningPrograms[9].courseIds[1] = value.learningPrograms[9].courseIds[0] }],
    ['short program sequence', value => { value.learningPrograms[9].courseIds = value.learningPrograms[9].courseIds.slice(0, 3) }],
    ['prerequisite order', value => { value.learningPrograms[9].courseIds.reverse() }],
    ['program duration', value => { value.learningPrograms[9].durationMinutes++ }],
    ['program objectives', value => { value.learningPrograms[9].learningObjectives = [] }],
    ['program learner state', value => { value.learningPrograms[9].state = 'COMPLETED' }],
    ['duplicate program title', value => { value.learningPrograms[10].title = value.learningPrograms[9].title }]
  ])('rejects %s without silently repairing input', (label, mutate) => {
    const invalid = clone()
    mutate(invalid)
    const before = JSON.stringify(invalid)
    expect(() => validateExpandedCatalog(invalid)).toThrow()
    expect(JSON.stringify(invalid)).toBe(before)
  })

  it.each([0, -1, 1.5, '90', NaN, Infinity])('rejects invalid duration %p', durationMinutes => {
    const invalid = clone()
    invalid.courses[19].durationMinutes = durationMinutes
    expect(() => validateExpandedCatalog(invalid)).toThrow('positive integer minutes')
  })

  it('detects an actual multi-course prerequisite cycle', () => {
    const invalid = clone()
    invalid.courses[19].prerequisites = [invalid.courses[20].id]
    invalid.courses[20].prerequisites = [invalid.courses[19].id]
    expect(() => validateExpandedCatalog(invalid)).toThrow('Circular prerequisite')
  })
})

describe('safe deterministic catalog output', () => {
  it('cannot write to the original catalog or generate from a changed baseline', () => {
    expect(() => writeCatalogAtomically(originalPath, catalog)).toThrow('must never be overwritten')
    const changed = structuredClone(originalSubset)
    changed.courses[0].title = 'Changed original'
    expect(() => generateExpandedCatalog(changed)).toThrow('approved 19-course/9-program baseline')
  })

  it('retains previous output and removes its temporary file when final replacement fails', () => {
    const directory = fs.mkdtempSync(path.join(process.env.TMPDIR, 'exl-phase14-catalog-'))
    const output = path.join(directory, 'catalog.json')
    fs.writeFileSync(output, 'previous valid output')
    const rename = jest.spyOn(fs, 'renameSync').mockImplementation(() => { throw new Error('Synthetic rename failure') })
    try {
      expect(() => writeCatalogAtomically(output, catalog)).toThrow('Synthetic rename failure')
      expect(fs.readFileSync(output, 'utf8')).toBe('previous valid output')
      expect(fs.readdirSync(directory)).toEqual(['catalog.json'])
    } finally {
      rename.mockRestore()
      fs.unlinkSync(output)
      fs.rmdirSync(directory)
    }
  })

  it('cleans a partially written temporary file without changing the prior fixture', () => {
    const directory = fs.mkdtempSync(path.join(process.env.TMPDIR, 'exl-phase14-catalog-'))
    const output = path.join(directory, 'catalog.json')
    fs.writeFileSync(output, 'previous valid output')
    const write = fs.writeFileSync
    const partial = jest.spyOn(fs, 'writeFileSync').mockImplementation((file, contents, options) => {
      write(file, contents.slice(0, 20), options)
      throw new Error('Synthetic partial-write failure')
    })
    try {
      expect(() => writeCatalogAtomically(output, catalog)).toThrow('Synthetic partial-write failure')
      expect(fs.readFileSync(output, 'utf8')).toBe('previous valid output')
      expect(fs.readdirSync(directory)).toEqual(['catalog.json'])
    } finally {
      partial.mockRestore()
      fs.unlinkSync(output)
      fs.rmdirSync(directory)
    }
  })

  it('refuses a symbolic-link output rather than following it', () => {
    const directory = fs.mkdtempSync(path.join(process.env.TMPDIR, 'exl-phase14-catalog-'))
    const target = path.join(directory, 'source.json')
    const output = path.join(directory, 'catalog.json')
    fs.writeFileSync(target, 'preserved source')
    fs.symlinkSync(target, output)
    try {
      expect(() => writeCatalogAtomically(output, catalog)).toThrow('symbolic-link output')
      expect(fs.readFileSync(target, 'utf8')).toBe('preserved source')
    } finally {
      fs.unlinkSync(output)
      fs.unlinkSync(target)
      fs.rmdirSync(directory)
    }
  })

  it('cannot overwrite the original through a directory alias', () => {
    const directory = fs.mkdtempSync(path.join(process.env.TMPDIR, 'exl-phase14-catalog-'))
    const alias = path.join(directory, 'source-directory')
    fs.symlinkSync(path.dirname(originalPath), alias, 'dir')
    try {
      expect(() => writeCatalogAtomically(path.join(alias, path.basename(originalPath)), catalog))
        .toThrow('must never be overwritten through a directory alias')
    } finally {
      fs.unlinkSync(alias)
      fs.rmdirSync(directory)
    }
  })
})

describeOriginal('direct original catalog preservation', () => {
  it('deeply equals all 19 original courses and all nine original learning programs', () => {
    const original = JSON.parse(originalSource)
    expect(originalSubset.courses).toEqual(original.courses)
    expect(originalSubset.learningPrograms).toEqual(original.learningPrograms)
  })

  it('leaves the original source bytes unchanged during regeneration', () => {
    generateExpandedCatalog(JSON.parse(originalSource))
    expect(fs.readFileSync(originalPath, 'utf8')).toBe(originalSource)
    expect(createHash('sha256').update(originalSource).digest('hex')).toBe(BASELINE_SHA256)
  })
})
