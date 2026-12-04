const fs = require('node:fs')
const registry = require('../actions/eds-block-registry/registry')
const { populateEdsBlockJson } = require('../actions/eds-block-populator/service')
const {
  getBlockPopulators, populateCardsBlock, populateColumnsBlock, populateHeroBlock
} = require('../actions/eds-block-populator/populators')
const {
  validateBlockData, validatePopulatedEdsJson, EdsBlockJsonError
} = require('../actions/eds-block-populator/validation')
const { buildEdsBlockData } = require('../actions/eds-block-orchestrator/service')
const { buildMockLearnerContext } = require('../actions/mock-learner-context/service')
const learners = require('../mocks/learners.mock.json')
const learnerActivity = require('../mocks/learner-activity.mock.json')

const catalog = {
  courses: [
    { id: 'course:17048545', title: 'VILT A1 - Build Content Fragments', description: '', typeLabel: 'Course' },
    { id: 'course:17048547', title: 'VILT A2 - Build Content Fragments', description: 'Synthetic test description', typeLabel: 'Course' },
    { id: 'course:16059668', title: 'Adobe Workfront Part 2 - 09OD', description: 'Synthetic test description', typeLabel: 'Course' },
    { id: 'course:14812888', title: 'Learn Photoshop : Fundamentals for Getting Started', description: '', typeLabel: 'Course' }
  ],
  learningPrograms: [
    { id: 'learningProgram:170593', title: 'LP Build Content Fragments', description: 'Synthetic test description', typeLabel: 'Learning program' }
  ]
}

function dataFor (learnerId = 'DEMO_USER_001', blocks = ['cards', 'columns', 'hero']) {
  const learnerContext = buildMockLearnerContext({ learnerId, learners, learnerActivity, catalog })
  return buildEdsBlockData({ learnerContext, blockPlan: { schemaVersion: 1, blocks } })
}

function factValues (facts) {
  return facts.entries.map(entry => entry.value)
}

afterEach(() => jest.restoreAllMocks())

describe('block-specific EDS JSON population', () => {
  it.each([
    ['DEMO_USER_001', 3, 'ready'],
    ['DEMO_USER_002', 0, 'empty'],
    ['DEMO_USER_003', 1, 'ready']
  ])('populates all three blocks truthfully for %s', (learnerId, cardCount, cardStatus) => {
    const blockData = dataFor(learnerId)
    const output = populateEdsBlockJson({ blockData })
    expect(output).toMatchObject({ schemaVersion: 1, demoOnly: true, source: 'synthetic-demo' })
    expect(output.sections.map(section => section.block)).toEqual(['cards', 'columns', 'hero'])
    expect(output.sections.map(section => section.status)).toEqual([cardStatus, 'ready', 'ready'])
    expect(output.sections[0].blockJson.rows).toHaveLength(cardCount)
    expect(() => validatePopulatedEdsJson(output, blockData)).not.toThrow()
  })

  it('creates one Cards body cell per learning object with exact title, description and labeled activity values', () => {
    const blockData = dataFor()
    const cards = populateEdsBlockJson({ blockData }).sections[0].blockJson
    expect(cards.rows).toHaveLength(3)
    for (const [index, row] of cards.rows.entries()) {
      const source = blockData.sections[0].data.items[index]
      expect(row.cells).toHaveLength(1)
      expect(row.cells[0].content).toEqual([
        { type: 'heading', level: 3, text: source.title },
        { type: 'paragraph', text: source.description },
        { type: 'facts', entries: [
          { label: 'Learning object ID', value: source.loId },
          { label: 'Type', value: source.type },
          { label: 'State', value: source.state },
          { label: 'Progress (%)', value: source.progressPercent }
        ] }
      ])
    }
    expect(cards.rows.map(row => factValues(row.cells[0].content[2]))).toEqual([
      ['course:17048545', 'course', 'STARTED', 40],
      ['course:17048547', 'course', 'COMPLETED', 100],
      ['learningProgram:170593', 'learningProgram', 'ENROLLED', 0]
    ])
  })

  it('preserves blank descriptions but omits only an absent optional paragraph', () => {
    const blockData = dataFor()
    expect(populateEdsBlockJson({ blockData }).sections[0].blockJson.rows[0].cells[0].content[1])
      .toEqual({ type: 'paragraph', text: '' })
    delete blockData.sections[0].data.items[0].description
    const content = populateEdsBlockJson({ blockData }).sections[0].blockJson.rows[0].cells[0].content
    expect(content).toHaveLength(2)
    expect(content.map(item => item.type)).toEqual(['heading', 'facts'])
  })

  it('populates the Manager completed Workfront course without links, images or recommendation metadata', () => {
    const blockData = dataFor('DEMO_USER_003', ['cards'])
    const content = populateEdsBlockJson({ blockData }).sections[0].blockJson.rows[0].cells[0].content
    expect(content[0].text).toBe('Adobe Workfront Part 2 - 09OD')
    expect(factValues(content[2])).toEqual(['course:16059668', 'course', 'COMPLETED', 100])
    expect(JSON.stringify(content)).not.toMatch(/image|href|url|badge|rating|recommended/i)
  })

  it('populates one Columns row with three heading/facts cells and numeric counts', () => {
    const blockData = dataFor()
    const columns = populateEdsBlockJson({ blockData }).sections[1].blockJson
    expect(columns.rows).toHaveLength(1)
    expect(columns.rows[0].cells).toHaveLength(3)
    expect(columns.rows[0].cells.map(cell => cell.content[0])).toEqual([
      { type: 'heading', level: 3, text: 'Course activity' },
      { type: 'heading', level: 3, text: 'Learning-program activity' },
      { type: 'heading', level: 3, text: 'Overall activity' }
    ])
    expect(columns.rows[0].cells.map(cell => cell.content[1].entries)).toEqual([
      [
        { label: 'Catalog total', value: 4 }, { label: 'Activity total', value: 2 },
        { label: 'ENROLLED', value: 0 }, { label: 'STARTED', value: 1 }, { label: 'COMPLETED', value: 1 }
      ],
      [
        { label: 'Catalog total', value: 1 }, { label: 'Activity total', value: 1 },
        { label: 'ENROLLED', value: 1 }, { label: 'STARTED', value: 0 }, { label: 'COMPLETED', value: 0 }
      ],
      [
        { label: 'Catalog total', value: 5 }, { label: 'Activity total', value: 3 },
        { label: 'ENROLLED', value: 1 }, { label: 'STARTED', value: 1 }, { label: 'COMPLETED', value: 1 }
      ]
    ])
  })

  it('keeps Business catalog totals distinct from truthful zero-activity values', () => {
    const columns = populateEdsBlockJson({ blockData: dataFor('DEMO_USER_002') }).sections[1].blockJson
    expect(columns.rows[0].cells.map(cell => factValues(cell.content[1]))).toEqual([
      [4, 0, 0, 0, 0], [1, 0, 0, 0, 0], [5, 0, 0, 0, 0]
    ])
  })

  it('uses profile-only Hero H2/text and omits unavailable image, CTA and optional skills', () => {
    const blockData = dataFor('DEMO_USER_002', ['hero'])
    expect(populateEdsBlockJson({ blockData }).sections[0].blockJson).toEqual({
      text: [
        { type: 'heading', level: 2, text: 'Business' },
        { type: 'facts', entries: [
          { label: 'Persona', value: 'business' },
          { label: 'Interests', value: ['Marketo', 'journeys', 'campaigns'] },
          { label: 'Simulated skills', value: ['Marketo'] }
        ] }
      ]
    })
    delete blockData.sections[0].data.simulatedSkills
    const hero = populateEdsBlockJson({ blockData }).sections[0].blockJson
    expect(hero.text[1].entries.map(entry => entry.label)).toEqual(['Persona', 'Interests'])
    expect(Object.keys(hero)).toEqual(['text'])
  })

  it('does not invent values for an explicitly empty interests/skills list', () => {
    const blockData = dataFor('DEMO_USER_001', ['hero'])
    blockData.sections[0].data.interests = []
    blockData.sections[0].data.simulatedSkills = []
    const hero = populateEdsBlockJson({ blockData }).sections[0].blockJson
    expect(factValues(hero.text[1])).toEqual(['developer', [], []])
  })

  it('retains every reordered/repeated occurrence and makes output copies independent', () => {
    const blockData = dataFor('DEMO_USER_001', ['columns', 'cards', 'hero', 'cards'])
    const output = populateEdsBlockJson({ blockData })
    expect(output.sections.map(section => section.block)).toEqual(['columns', 'cards', 'hero', 'cards'])
    expect(output.sections[1]).toEqual(output.sections[3])
    output.sections[1].blockJson.rows[0].cells[0].content[0].text = 'Changed output'
    expect(output.sections[3].blockJson.rows[0].cells[0].content[0].text).toBe('VILT A1 - Build Content Fragments')
  })

  it('preserves empty and blocked statuses/reasons without dropping or populating blocked sections', () => {
    const blockData = dataFor('DEMO_USER_002', ['cards', 'hero', 'columns', 'cards'])
    blockData.sections[1] = { block: 'hero', status: 'blocked', reason: 'required_source_unavailable', data: null }
    const output = populateEdsBlockJson({ blockData })
    expect(output.sections[0]).toEqual({
      block: 'cards', status: 'empty', reason: 'no_learner_activity', blockJson: { rows: [] }
    })
    expect(output.sections[1]).toEqual({ block: 'hero', status: 'blocked', reason: 'required_source_unavailable' })
    expect(output.sections[3]).toEqual(output.sections[0])
    expect(output.sections.map(section => section.block)).toEqual(blockData.sections.map(section => section.block))
  })

  it('has complete population function coverage and never calls a blocked/empty populator', () => {
    const mapping = Object.fromEntries(Object.entries(getBlockPopulators()).map(([name, fn]) => [name, jest.fn(fn)]))
    expect(Object.keys(mapping).sort()).toEqual(registry.getRenderableBlocks().map(block => block.name).sort())
    const blockData = dataFor('DEMO_USER_002')
    blockData.sections[2] = { block: 'hero', status: 'blocked', reason: 'required_source_unavailable', data: null }
    populateEdsBlockJson({ blockData }, { getPopulators: () => mapping })
    expect(mapping.cards).not.toHaveBeenCalled()
    expect(mapping.hero).not.toHaveBeenCalled()
    expect(mapping.columns).toHaveBeenCalledTimes(1)
    delete mapping.hero
    expect(typeof getBlockPopulators().hero).toBe('function')
    expect(() => populateEdsBlockJson({ blockData }, { getPopulators: () => mapping })).toThrow('Missing population function for hero')
  })

  it('fails clearly for invalid population mappings, malformed output and unexpected function errors', () => {
    const blockData = dataFor()
    const extra = { ...getBlockPopulators(), header: populateHeroBlock }
    expect(() => populateEdsBlockJson({ blockData }, { getPopulators: () => extra })).toThrow('registry-renderable')
    const badOutput = { ...getBlockPopulators(), cards: () => ({ rows: [] }) }
    expect(() => populateEdsBlockJson({ blockData }, { getPopulators: () => badOutput })).toThrow('exactly 3 entries')
    const failed = { ...getBlockPopulators(), cards: () => { throw new Error('private credential or internal path') } }
    expect(() => populateEdsBlockJson({ blockData }, { getPopulators: () => failed })).toThrow('cards population function failed')
  })

  it('preserves inputs and is deterministic without file reads or external requests', () => {
    const blockData = dataFor()
    const before = structuredClone(blockData)
    const read = jest.spyOn(fs, 'readFileSync').mockImplementation(() => { throw new Error('Unexpected file read') })
    const fetch = jest.spyOn(global, 'fetch').mockImplementation(() => { throw new Error('Unexpected network request') })
    try {
      const first = populateEdsBlockJson({ blockData })
      expect(populateEdsBlockJson({ blockData })).toEqual(first)
      expect(blockData).toEqual(before)
      expect(JSON.parse(JSON.stringify(first))).toEqual(first)
      first.sections[2].blockJson.text[1].entries[1].value.push('Changed output')
      expect(blockData).toEqual(before)
      expect(read).not.toHaveBeenCalled()
      expect(fetch).not.toHaveBeenCalled()
    } finally {
      read.mockRestore()
      fetch.mockRestore()
    }
  })

  it('runs dedicated transformations rather than assuming one universal row structure', () => {
    const blockData = dataFor()
    expect(Object.keys(populateCardsBlock(blockData.sections[0].data))).toEqual(['rows'])
    expect(populateColumnsBlock(blockData.sections[1].data).rows[0].cells).toHaveLength(3)
    expect(Object.keys(populateHeroBlock(blockData.sections[2].data))).toEqual(['text'])
  })
})

describe('strict semantic input and block JSON validation', () => {
  it.each([undefined, null, {}, { blockData: {} }, { blockData: dataFor(), extra: true }])('rejects invalid service input %#', input => {
    expect(() => populateEdsBlockJson(input)).toThrow(EdsBlockJsonError)
  })

  it.each([
    data => { data.schemaVersion = 2 },
    data => { data.demoOnly = false },
    data => { data.source = 'live-data' },
    data => { data.extra = true },
    data => { data.sections = [] },
    data => { data.sections = new Array(1) },
    data => { data.sections[0].status = 'unknown' },
    data => { delete data.sections[0].data },
    data => { data.sections[0].extra = undefined },
    data => { data.sections[0].data.items[0].type = 'learningProgram' },
    data => { data.sections[0].data.items.push(structuredClone(data.sections[0].data.items[0])) },
    data => { data.sections[0].data.items[0].state = 'PAUSED' },
    data => { data.sections[0].data.items[0].progressPercent = '40' },
    data => { data.sections[0].data.items[0].progressPercent = Infinity },
    data => { data.sections[0].data.items[0].progressPercent = 0 },
    data => { data.sections[0].data.items[0].image = 'https://example.test/image.png' },
    data => { data.sections[1].data.courses.enrolled = -1 },
    data => { data.sections[1].data.courses.activityTotal = 99 },
    data => { data.sections[1].data.overall.completed = 2 },
    data => { data.sections[2].data.interests = new Array(1) },
    data => { data.sections[2].data.name = 'Invented name' }
  ])('rejects malformed Phase 7 data %#', change => {
    const blockData = dataFor()
    change(blockData)
    expect(() => validateBlockData(blockData)).toThrow()
  })

  it.each([
    'unknown-block', 'header', 'footer', 'fragment',
    'pl-todays-plan', 'pl-cohort-readiness', 'pl-my-priorities', 'pl-recommended'
  ])('rejects unregistered or ineligible block %s', name => {
    const blockData = dataFor()
    blockData.sections[0].block = name
    expect(() => populateEdsBlockJson({ blockData })).toThrow(/registered name|planner-eligible/)
  })

  it('retains the six-instance plan bound and registry repeatability rule', () => {
    const six = dataFor('DEMO_USER_001', Array(6).fill('cards'))
    expect(populateEdsBlockJson({ blockData: six }).sections).toHaveLength(6)
    six.sections.push(structuredClone(six.sections[0]))
    expect(() => populateEdsBlockJson({ blockData: six })).toThrow('1 to 6 instances')
    const repeated = dataFor('DEMO_USER_001', ['cards', 'cards'])
    const lookup = registry.getBlockByName
    jest.spyOn(registry, 'getBlockByName').mockImplementation(name => ({ ...lookup(name), repeatable: false }))
    expect(() => populateEdsBlockJson({ blockData: repeated })).toThrow('not repeatable')
  })

  it.each([
    output => { output.schemaVersion = 2 },
    output => { output.extra = true },
    output => { output.sections.reverse() },
    output => { output.sections[0].status = 'empty' },
    output => { output.sections[0].blockJson.rows = {} },
    output => { output.sections[0].blockJson.rows[0].cells = [] },
    output => { output.sections[0].blockJson.rows[0].cells.push({ content: [] }) },
    output => { output.sections[0].blockJson.rows[0].cells[0].content = [] },
    output => { output.sections[0].blockJson.rows[0].cells[0].content[0].type = 'script' },
    output => { output.sections[0].blockJson.rows[0].cells[0].content[0].level = 1 },
    output => { output.sections[0].blockJson.rows[0].cells[0].content[0].text = 'Invented title' },
    output => { output.sections[0].blockJson.rows[0].cells[0].content[0].html = 'unsupported' },
    output => { output.sections[0].blockJson.rows[0].cells[0].content[2].entries[3].value = '40' },
    output => { output.sections[1].blockJson.rows.push(structuredClone(output.sections[1].blockJson.rows[0])) },
    output => { output.sections[1].blockJson.rows[0].cells.pop() },
    output => { output.sections[1].blockJson.rows[0].cells[0].content[1].entries[0].value = 99 },
    output => { output.sections[2].blockJson.image = 'https://example.test/image.png' },
    output => { output.sections[2].blockJson.cta = { href: 'https://example.test' } },
    output => { output.sections[2].blockJson.text[0].level = 1 },
    output => { delete output.sections[2].blockJson.text[0].text },
    output => { output.sections[2].blockJson.text[1].entries.push({ label: 'Goal', value: 'Invented goal' }) }
  ])('rejects malformed rows/cells/types/values, fabricated fields or order changes %#', change => {
    const blockData = dataFor()
    const output = populateEdsBlockJson({ blockData })
    change(output)
    expect(() => validatePopulatedEdsJson(output, blockData)).toThrow()
  })

  it.each(['<script>alert(1)</script>', '<img src=x>', '<!-- comment -->', 'https://example.test/asset', 'javascript:alert(1)'])('rejects raw markup or URL text %s without repairing source', value => {
    const blockData = dataFor()
    blockData.sections[0].data.items[0].description = value
    expect(() => populateEdsBlockJson({ blockData })).toThrow('markup or URL')
    expect(blockData.sections[0].data.items[0].description).toBe(value)
  })

  it('rejects markup in output even when the source was valid plain text', () => {
    const blockData = dataFor()
    const output = populateEdsBlockJson({ blockData })
    output.sections[2].blockJson.text[0].text = '<b>Developer</b>'
    expect(() => validatePopulatedEdsJson(output, blockData)).toThrow('markup or URL')
  })

  it('accepts only the valid empty Cards JSON and preserves blocked reason-only sections', () => {
    const blockData = dataFor('DEMO_USER_002')
    blockData.sections[2] = { block: 'hero', status: 'blocked', reason: 'required_source_unavailable', data: null }
    const output = populateEdsBlockJson({ blockData })
    const changed = structuredClone(output)
    changed.sections[2].blockJson = { text: [] }
    expect(() => validatePopulatedEdsJson(changed, blockData)).toThrow('unexpected')
    const changedReason = structuredClone(output)
    changedReason.sections[0].reason = 'other_reason'
    expect(() => validatePopulatedEdsJson(changedReason, blockData)).toThrow('reasons must be preserved')
    const invalidEmpty = structuredClone(blockData)
    invalidEmpty.sections[1] = { block: 'columns', status: 'empty', reason: 'no_activity', data: {} }
    expect(() => validateBlockData(invalidEmpty)).toThrow('Only Cards')
    const invalidBlocked = structuredClone(blockData)
    invalidBlocked.sections[2].data = {}
    expect(() => validateBlockData(invalidBlocked)).toThrow('must be null')
    const missingReason = structuredClone(blockData)
    delete missingReason.sections[2].reason
    expect(() => validateBlockData(missingReason)).toThrow('machine-readable reason')
  })
})
