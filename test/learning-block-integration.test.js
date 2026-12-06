const fs = require('node:fs')
const { Readable } = require('node:stream')
const { createServer } = require('../scripts/mock-for-you')
const registry = require('../actions/eds-block-registry/registry')
const { validateRenderingPlan } = require('../actions/eds-block-registry/rendering-plan')
const { validateBlockPlan } = require('../actions/eds-block-planner/validation')
const { planEdsBlocks } = require('../actions/eds-block-planner/service')
const { getMockLearnerContext } = require('../actions/mock-learner-context/api')
const { buildMockLearnerPage } = require('../actions/mock-learner-page/service')
const { buildEdsBlockData } = require('../actions/eds-block-orchestrator/service')
const { getBlockDataHandlers, buildAchievementsData } = require('../actions/eds-block-orchestrator/handlers')
const { populateEdsBlockJson } = require('../actions/eds-block-populator/service')
const { validatePopulatedBlocks } = require('../actions/eds-block-populator/validation')
const { renderEdsSections } = require('../actions/eds-html-renderer/service')
const { getBlockRenderers } = require('../actions/eds-html-renderer/renderers')
const { LEARNING_BLOCKS, FACT_LABELS } = require('../actions/shared/learning-blocks')
const { resolveMyHubAvailability } = require('../actions/eds-block-planner/availability')
const { PERSONALIZED_HERO } = require('../actions/shared/learning-blocks')
const { assessmentLevel } = require('../actions/mock-learner-activity/validation')

const IDS = Array.from({ length: 10 }, (_, index) => `DEMO_USER_${String(index + 1).padStart(3, '0')}`)
const PLANS = [
  ['learning-spotlight', 'learning-stats', 'continue-learning', 'recommended-learning', 'learning-path', 'skills-development'],
  ['explore-categories', 'achievements']
]
const contexts = new Map()

beforeAll(() => {
  IDS.forEach(id => {
    const result = getMockLearnerContext(id)
    if (result.statusCode !== 200) throw new Error('Approved synthetic test context is unavailable.')
    contexts.set(id, result.body)
  })
})
afterEach(() => jest.restoreAllMocks())

function sourcesFor (id = IDS[0]) {
  const sources = {
    schemaVersion: 1, demoOnly: true, source: 'controlled-integration-test', learnerId: id,
    feature: { kind: 'course', loId: 'course:17048545' },
    recommendations: [
      { kind: 'course', loId: 'course:demo-v2-web-react-components', reason: 'Explicit controlled integration test selection.' },
      { kind: 'learningProgram', loId: 'learningProgram:demo-v2-web' }
    ]
  }
  if (id === IDS[0]) sources.learningProgramId = 'learningProgram:demo-v2-web'
  return sources
}

function semantic (blocks, id = IDS[0], blockSources = sourcesFor(id), context = contexts.get(id)) {
  return buildEdsBlockData({
    learnerContext: context, blockPlan: { schemaVersion: 1, blocks },
    ...(blockSources === undefined ? {} : { blockSources })
  })
}

function pipeline (blocks, id = IDS[0], blockSources = sourcesFor(id)) {
  const data = semantic(blocks, id, blockSources)
  const populated = populateEdsBlockJson({ blockData: data })
  return { data, populated, rendered: renderEdsSections({ populatedBlocks: populated }) }
}

describe('renderable inventory with independent Phase 18 static approval', () => {
  it.each(LEARNING_BLOCKS)('retains implemented %s rendering while static planning is enabled', name => {
    const block = registry.getBlockByName(name)
    expect(block).toMatchObject({
      plannerEligible: true, repeatable: true, authoringContractStatus: 'modeled',
      renderingReadiness: { runtimeDataContract: 'implemented', dataHandler: 'implemented', htmlRenderer: 'implemented' }
    })
    expect(registry.getRenderableBlocks().some(item => item.name === name)).toBe(true)
    expect(validateBlockPlan(JSON.stringify({ schemaVersion: 1, blocks: [name] })).blocks).toEqual([name])
    expect(validateRenderingPlan({ schemaVersion: 1, blocks: [name, name] }).blocks).toEqual([name, name])
    const changed = registry.getBlockRegistry()
    Object.assign(changed.find(item => item.name === name), { category: 'content', plannerEligible: true })
    expect(() => registry.validateBlockRegistry(changed)).toThrow('Incorrect learning category')
  })

  it('retains the original candidate order and bounds the expanded request to available names only', async () => {
    const generateContent = jest.fn().mockResolvedValue('{"schemaVersion":1,"blocks":["cards"]}')
    await planEdsBlocks({ learnerContext: contexts.get(IDS[0]) }, { createClient: () => ({ generateContent }) })
    const request = generateContent.mock.calls[0][0]
    expect(registry.getPlannerEligibleBlocks().map(block => block.name)).toEqual(['cards', 'columns', 'hero', ...LEARNING_BLOCKS])
    expect(request.generationConfig.responseSchema.properties.blocks.items.enum).toEqual([
      'cards', 'columns', 'hero', 'learning-stats', 'continue-learning', 'skills-development', 'explore-categories', 'achievements'
    ])
    expect(request.generationConfig.responseSchema.properties.blocks.maxItems).toBe(6)
    expect(JSON.stringify(request.contents)).not.toMatch(/course:|learningProgram:|goal:|session:|assessment:|catalog|recordedLearning/)
  })

  it.each([[], Array(7).fill('learning-stats'), ['header'], ['fragment'], ['pl-recommended'], ['Learning-Stats']].map(blocks => [blocks]))(
    'rejects nonrenderable, empty or over-limit controlled plans %p', blocks => {
      expect(() => validateRenderingPlan({ schemaVersion: 1, blocks })).toThrow()
    })
})

describe('all new blocks through real synthetic context and composition', () => {
  it.each(IDS)('renders supported fields and truthful omissions for %s without I/O in downstream layers', id => {
    const before = structuredClone(contexts.get(id))
    const read = jest.spyOn(fs, 'readFileSync').mockImplementation(() => { throw new Error('No handler dataset reads') })
    const fetch = jest.spyOn(global, 'fetch').mockImplementation(() => { throw new Error('No downstream HTTP') })
    const outputs = PLANS.map(plan => pipeline(plan, id))
    outputs.forEach(({ data, populated, rendered }) => {
      expect(data.sections.map(section => section.block)).toEqual(populated.sections.map(section => section.block))
      expect(rendered.sections.length + rendered.omittedSections.length).toBe(data.sections.length)
      expect(rendered).toMatchObject({ schemaVersion: 1, demoOnly: true, source: 'synthetic-demo' })
      expect(() => validatePopulatedBlocks(populated)).not.toThrow()
    })
    expect(contexts.get(id)).toEqual(before)
    expect(read).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('omits unsupported New Joiner path/awards without adding memberships or achievements', () => {
    const outputs = PLANS.map(plan => pipeline(plan, 'DEMO_USER_010'))
    expect(outputs.flatMap(output => output.rendered.omittedSections).map(section => section.reason))
      .toEqual(expect.arrayContaining(['no_enrolled_learning_program', 'no_explicit_achievements']))
  })

  it.each(['DEMO_USER_001', 'DEMO_USER_004', 'DEMO_USER_006', 'DEMO_USER_010'])(
    'uses the existing page composer for availability-valid controlled subsets for %s with no Gemini call', async id => {
      const fetch = jest.spyOn(global, 'fetch').mockImplementation(() => { throw new Error('No provider or internal HTTP') })
      const { availableBlocks } = resolveMyHubAvailability({ learnerContext: contexts.get(id) })
      for (const group of PLANS) {
        const blocks = group.filter(name => availableBlocks.includes(name)).slice(0, 5)
        const output = await buildMockLearnerPage({
          learnerId: id,
          dependencies: {
            plan: async () => ({ schemaVersion: 1, blocks }),
            buildData: input => buildEdsBlockData({ ...input, blockSources: sourcesFor(id) })
          }
        })
        expect(Object.keys(output)).toEqual(['schemaVersion', 'demoOnly', 'source', 'sections', 'omittedSections', 'optionalPlan'])
        expect(output.sections[0]).toMatchObject({ planIndex: 0, block: PERSONALIZED_HERO })
        expect(output.sections.slice(1).every(section => blocks[section.planIndex - 1] === section.block)).toBe(true)
      }
      expect(fetch).not.toHaveBeenCalled()
    })

  it('does not convert the catalog or missing selectors into feature/recommendation data', () => {
    const output = buildEdsBlockData({
      learnerContext: contexts.get(IDS[0]),
      blockPlan: { schemaVersion: 1, blocks: ['learning-spotlight', 'recommended-learning'] }
    })
    expect(output.sections.map(section => [section.status, section.reason, section.data])).toEqual([
      ['blocked', 'feature_selection_unavailable', null],
      ['blocked', 'recommendation_selection_unavailable', null]
    ])
    const knownEmpty = semantic(['learning-spotlight', 'recommended-learning'], IDS[0],
      { ...sourcesFor(), feature: null, recommendations: [] })
    expect(knownEmpty.sections.map(section => section.status)).toEqual(['empty', 'empty'])
  })

  it.each([
    sources => { sources.learnerId = 'DEMO_USER_010' },
    sources => { sources.feature.loId = 'course:not-in-the-catalog' },
    sources => { sources.feature.kind = 'learningProgram' },
    sources => { sources.feature.title = 'Unapproved replacement title' },
    sources => { sources.recommendations.push(sources.recommendations[0]) },
    sources => { sources.feature.action = { href: 'https://external.test/course', label: 'Unapproved' } }
  ])('rejects invalid explicit selections rather than correcting or dropping them', mutate => {
    const sources = sourcesFor()
    mutate(sources)
    expect(() => semantic(['learning-spotlight', 'recommended-learning'], IDS[0], sources)).toThrow()
  })

  it('retains exact progress, source activity order and no metadata inferred from legacy titles', () => {
    const items = semantic(['continue-learning']).sections[0].data.items
    const expected = contexts.get(IDS[0]).activity.enrollments.filter(item => item.type === 'course' && item.state === 'STARTED')
    expect(items.map(item => [item.loId, item.state, item.progressPercent]))
      .toEqual(expected.map(item => [item.loId, item.state, item.progressPercent]))
    expect(items[0]).not.toHaveProperty('deliveryFormat')
    expect(items[0]).not.toHaveProperty('category')
    expect(items.every(item => !Object.hasOwn(item, 'action') && !Object.hasOwn(item, 'image'))).toBe(true)
  })

  it('does not manufacture recorded hours, assessed-skill counts or active-program counts', () => {
    const hr = semantic(['learning-stats'], 'DEMO_USER_008').sections[0].data.items
    expect(hr.find(item => item.metric === 'recorded-learning-hours').value).toBeNull()
    expect(hr.find(item => item.metric === 'assessed-skills').value).toBe(0)
    expect(hr.find(item => item.metric === 'active-programs').value).toBeNull()
    const baseline = structuredClone(contexts.get(IDS[0]))
    delete baseline.learning
    const items = semantic(['learning-stats'], IDS[0], sourcesFor(), baseline).sections[0].data.items
    expect(items.find(item => item.metric === 'recorded-learning-hours').value).toBeNull()
    expect(items.find(item => item.metric === 'assessed-skills').value).toBeNull()
    expect(items.find(item => item.metric === 'enrolled-courses').value).toBe(baseline.summary.courses.enrolled)
  })

  it('preserves explicit program choice, null legacy membership, course sequence and existing derived progress', () => {
    const noChoice = buildEdsBlockData({
      learnerContext: contexts.get(IDS[0]), blockPlan: { schemaVersion: 1, blocks: ['learning-path'] }
    }).sections[0]
    expect(noChoice).toMatchObject({ status: 'blocked', reason: 'learning_program_selection_required' })
    const legacy = semantic(['learning-path'], IDS[0], { ...sourcesFor(), learningProgramId: 'learningProgram:170593' }).sections[0]
    expect(legacy).toMatchObject({ status: 'blocked', reason: 'program_membership_unavailable' })
    const path = semantic(['learning-path']).sections[0].data.items
    const program = contexts.get(IDS[0]).catalog.learningPrograms.find(item => item.id === 'learningProgram:demo-v2-web')
    expect(path.slice(1).map(item => item.loId)).toEqual(program.courseIds)
    expect(path[0].progressPercent).toBe(57.5)
    expect(path.slice(1).map(item => item.progressPercent)).toEqual([100, 100, 100, 45, 0, 0])
    expect(path.every(item => !Object.hasOwn(item, 'access') && !Object.hasOwn(item, 'action'))).toBe(true)
    expect(() => semantic(['learning-path'], 'DEMO_USER_010',
      { ...sourcesFor('DEMO_USER_010'), learningProgramId: program.id })).toThrow('must be enrolled')
  })

  it('uses the existing latest practice result and preserves distinct evidence types and null proficiency', () => {
    const items = semantic(['skills-development'], 'DEMO_USER_004').sections[0].data.items
    const python = items.find(item => item.skill === 'Python fundamentals')
    expect(python).toMatchObject({
      score: 91, scoreScale: 100, practiceLabel: 'Advanced practice',
      assessedAt: '2026-10-30T18:00:00.000Z', provenance: 'synthetic-demo'
    })
    expect(python.evidence).toEqual(['GOAL', 'COURSE_COMPLETION', 'ASSESSMENT'])
    expect(python.related.every(item => contexts.get('DEMO_USER_004').catalog.courses.some(course => course.id === item.loId) ||
      contexts.get('DEMO_USER_004').catalog.learningPrograms.some(program => program.id === item.loId))).toBe(true)
    const novice = semantic(['skills-development'], 'DEMO_USER_010').sections[0].data.items
    expect(novice.every(item => item.score === null && item.practiceLabel === null && item.provenance === null)).toBe(true)
  })

  it('retains an explicit controlled zero-score edge case without changing the saved assessment fixture', () => {
    const context = structuredClone(contexts.get('DEMO_USER_009'))
    const skill = context.learning.skills.find(item => item.proficiency !== null)
    const assessment = context.learning.assessments.find(item => item.id === skill.proficiency.assessmentId)
    assessment.score = 0
    Object.assign(skill.proficiency, { score: 0, label: assessmentLevel(0) })
    const item = semantic(['skills-development'], 'DEMO_USER_009', sourcesFor('DEMO_USER_009'), context).sections[0].data.items.find(item => item.score === 0)
    expect(item).toBeDefined()
    expect(item).toMatchObject({ score: 0, scoreScale: 100, provenance: 'synthetic-demo' })
    expect(item.practiceLabel).toBe(skill.proficiency.label)
  })

  it('rejects duplicated selected evidence instead of silently choosing one row', () => {
    const context = structuredClone(contexts.get(IDS[0]))
    context.learning.skills.push(structuredClone(context.learning.skills[0]))
    expect(() => semantic(['skills-development'], IDS[0], sourcesFor(), context)).toThrow('Duplicate')
  })

  it.each(['skills', 'assessments', 'goals', 'achievements', 'sessions', 'history'])(
    'rejects cross-learner %s evidence', field => {
      const context = structuredClone(contexts.get(IDS[0]))
      context.learning[field][0].learnerId = 'DEMO_USER_010'
      expect(() => semantic(['skills-development'], IDS[0], sourcesFor(), context)).toThrow()
    })

  it('counts valid category assignments without assigning the original nineteen records', () => {
    const data = semantic(['explore-categories']).sections[0].data
    expect(Object.fromEntries(data.items.map(item => [item.category, item.courseCount]))).toEqual({
      Technology: 70, Business: 42, Leadership: 33, 'Data & AI': 52,
      'Design & UX': 28, Marketing: 28, 'Project Management': 28
    })
    expect(data.items.reduce((sum, item) => sum + item.courseCount, 0)).toBe(281)
    expect(contexts.get(IDS[0]).catalog.courses.filter(item => item.category === undefined)).toHaveLength(19)
    const context = structuredClone(contexts.get(IDS[0]))
    const protectedIds = new Set([
      ...context.activity.enrollments.map(item => item.loId),
      ...context.catalog.learningPrograms.flatMap(item => item.courseIds || []),
      ...context.catalog.courses.flatMap(item => item.prerequisites || [])
    ])
    const index = context.catalog.courses.findIndex(item => item.category === 'Technology' && !protectedIds.has(item.id))
    expect(index).toBeGreaterThan(-1)
    context.catalog.courses.splice(index, 1)
    context.summary.courses.catalogTotal -= 1
    context.summary.overall.catalogTotal -= 1
    expect(semantic(['explore-categories'], IDS[0], sourcesFor(), context).sections[0].data.items[0].courseCount).toBe(69)
  })

  it('requires explicit awards and matching internal certificate/completion relationships', () => {
    const scientist = semantic(['achievements'], 'DEMO_USER_004').sections[0].data.items[0]
    expect(scientist).toMatchObject({
      type: 'PROGRAM_COMPLETION', state: 'COMPLETED', provenance: 'synthetic-demo',
      certificateStatus: 'SYNTHETIC_COMPLETION_RECORD', certificateId: 'certificate:DEMO_USER_004:python-sequence'
    })
    expect(scientist).not.toHaveProperty('action')
    const context = structuredClone(contexts.get('DEMO_USER_004'))
    context.learning.certificates[0].achievementId = 'achievement:wrong'
    expect(() => buildAchievementsData({ learnerContext: context })).toThrow('relationship')
    context.learning.achievements = []
    expect(buildAchievementsData({ learnerContext: context }).status).toBe('empty')
  })

  it('rejects fabricated handler output while executing each selected handler once', () => {
    const mapping = Object.fromEntries(Object.entries(getBlockDataHandlers()).map(([name, handler]) => [name, jest.fn(handler)]))
    const input = {
      learnerContext: contexts.get(IDS[0]),
      blockPlan: { schemaVersion: 1, blocks: ['learning-stats', 'continue-learning', 'learning-stats'] }
    }
    buildEdsBlockData(input, { getHandlers: () => mapping })
    expect(mapping['learning-stats']).toHaveBeenCalledTimes(2)
    expect(mapping['continue-learning']).toHaveBeenCalledTimes(1)
    mapping['continue-learning'] = args => {
      const result = getBlockDataHandlers()['continue-learning'](args)
      result.data.items[0].progressPercent = 99
      return result
    }
    expect(() => buildEdsBlockData(input, { getHandlers: () => mapping })).toThrow('source')
  })

  it('does not forward arbitrary query/body block selection through the existing HTTP handler', async () => {
    const getPage = jest.fn().mockResolvedValue({ statusCode: 200, body: { controlledRoutingProbe: true } })
    const server = createServer({ getPage })
    const dispatch = (method, url) => new Promise(resolve => {
      const request = Readable.from([])
      Object.assign(request, { method, url, headers: { host: '127.0.0.1:9081', origin: 'http://localhost:3000' } })
      let status
      server.emit('request', request, {
        writeHead: code => { status = code },
        end: body => resolve({ status, body: JSON.parse(body) })
      })
    })
    try {
      const result = await dispatch('GET', '/api/mock/learners/DEMO_USER_001/page?blocks=learning-stats&plan=arbitrary')
      expect(result.status).toBe(200)
      expect(getPage.mock.calls).toEqual([['DEMO_USER_001']])
      expect((await dispatch('POST', '/api/mock/learners/DEMO_USER_001/page')).status).toBe(405)
      expect(getPage).toHaveBeenCalledTimes(1)
    } finally {
      server.removeAllListeners()
    }
  })
})

describe('block-specific JSON and closed escaped HTML', () => {
  it.each(LEARNING_BLOCKS)('populates and renders the exact four-cell %s contract', block => {
    const { data, populated, rendered } = pipeline([block])
    const json = populated.sections[0].blockJson
    expect(json.rows[0].cells).toHaveLength(1)
    expect(json.rows.slice(1).every(row => row.cells.length === 4)).toBe(true)
    expect(json.rows.length).toBe(data.sections[0].data.items.length + 1)
    expect(rendered.sections[0]).toMatchObject({ planIndex: 0, block })
    expect(rendered.sections[0].html).toContain(`<div class="${block}">`)
    const corrupted = structuredClone(populated)
    corrupted.sections[0].blockJson.rows[1].cells.push({ content: [] })
    expect(() => renderEdsSections({ populatedBlocks: corrupted })).toThrow()
    const scripts = getBlockRenderers()
    scripts[block] = () => `<div class="${block}" onclick="bad()">bad</div>`
    expect(() => renderEdsSections({ populatedBlocks: populated }, { getRenderers: () => scripts })).toThrow()
  })

  it('preserves null/zero as typed values and omits unavailable blocks at original indexes', () => {
    const { populated, rendered } = pipeline(['learning-spotlight', 'learning-stats', 'recommended-learning'],
      IDS[0], { ...sourcesFor(), feature: null, recommendations: [] })
    const rows = populated.sections[1].blockJson.rows
    expect(rows.find(row => row.cells.length === 4 && row.cells[0].content[0]?.value === 'active-programs').cells[2].content[0].value).toBeNull()
    expect(rows.find(row => row.cells.length === 4 && row.cells[0].content[0]?.value === 'completed-programs').cells[2].content[0].value).toBe(0)
    expect(rendered.sections.map(section => section.planIndex)).toEqual([1])
    expect(rendered.omittedSections.map(section => section.planIndex)).toEqual([0, 2])
  })

  it('escapes all five special characters in supplied text/attributes without treating them as HTML', () => {
    const data = semantic(['learning-spotlight'])
    const item = data.sections[0].data.items[0]
    item.title = `Literal & <script> "quoted" 'text'`
    item.description = `Provided & < > " '`
    item.image = { src: '/icons/search.svg?case=one&mode=test', alt: `Contract-only & < > " ' alternative` }
    item.action = { href: '/learning-blocks?case=one&mode=test#preview-target', label: `Preview & < > " '` }
    const populated = populateEdsBlockJson({ blockData: data })
    const html = renderEdsSections({ populatedBlocks: populated }).sections[0].html
    for (const entity of ['&amp;', '&lt;', '&gt;', '&quot;', '&#39;']) expect(html).toContain(entity)
    expect(html).not.toContain('<script>')
    expect(html).not.toContain(' onerror=')
  })

  it.each([
    { image: { src: 'https://external.test/image.png', alt: 'Unapproved' } },
    { action: { href: '//external.test', label: 'Unapproved' } },
    { action: { href: '#', label: 'Placeholder' } },
    { action: { href: 'data:text/html,test', label: 'Unsafe' } },
    { secondaryAction: { href: '#preview-target', label: 'Cannot silently become primary' } }
  ])('rejects unsupported media/action JSON %p', change => {
    const data = semantic(['learning-spotlight'])
    Object.assign(data.sections[0].data.items[0], change)
    expect(() => populateEdsBlockJson({ blockData: data })).toThrow()
  })

  it('uses the binding Award type label and rejects the alternative Type label', () => {
    const output = pipeline(['achievements'])
    expect(output.rendered.sections[0].html).toContain(`<strong>${FACT_LABELS.type}:</strong>`)
    const json = structuredClone(output.populated)
    json.sections[0].blockJson.rows[1].cells[1].content[0].entries.find(entry => entry.label === 'Award type').label = 'Type'
    expect(() => validatePopulatedBlocks(json)).toThrow()
  })
})
