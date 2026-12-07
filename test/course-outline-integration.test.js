const fs = require('node:fs')
const { Readable } = require('node:stream')
const { createServer } = require('../scripts/mock-for-you')
const dataset = require('../mocks/curriculum-program-instances.mock.json')
const { getMockLearnerContext } = require('../actions/mock-learner-context/api')
const { projectLearnerCurriculum } = require('../actions/mock-curriculum/service')
const { COURSE_OUTLINE: OUTLINE, validateCourseOutlineData } = require('../actions/shared/course-outline')
const { LearningBlockError } = require('../actions/shared/learning-blocks')
const registry = require('../actions/eds-block-registry/registry')
const { validateRenderingPlan } = require('../actions/eds-block-registry/rendering-plan')
const { validateBlockPlan, validateMyHubPlan } = require('../actions/eds-block-planner/validation')
const { resolveMyHubAvailability } = require('../actions/eds-block-planner/availability')
const { buildMockLearnerPage } = require('../actions/mock-learner-page/service')
const { buildEdsBlockData } = require('../actions/eds-block-orchestrator/service')
const { getBlockDataHandlers, buildCourseOutlineData } = require('../actions/eds-block-orchestrator/handlers')
const { populateEdsBlockJson } = require('../actions/eds-block-populator/service')
const { getBlockPopulators, populateCourseOutlineBlock } = require('../actions/eds-block-populator/populators')
const { validatePopulatedBlocks, validatePopulatedEdsJson } = require('../actions/eds-block-populator/validation')
const { readCourseOutlineJson } = require('../actions/eds-block-populator/course-outline-validation')
const { renderEdsSections } = require('../actions/eds-html-renderer/service')
const { getBlockRenderers, renderCourseOutlineBlock } = require('../actions/eds-html-renderer/renderers')
const { validateRenderedEdsSections } = require('../actions/eds-html-renderer/validation')

const contexts = []
beforeAll(() => {
  for (const id of dataset.learnerIds) {
    const result = getMockLearnerContext(id)
    if (result.statusCode !== 200) throw new Error('Approved source context is unavailable')
    contexts.push(result.body)
  }
})
afterEach(() => jest.restoreAllMocks())

function input (id = 'DEMO_USER_002', selection, data = dataset) {
  return {
    learnerContext: contexts.find(context => context.learner.id === id),
    blockPlan: { schemaVersion: 1, blocks: [OUTLINE] },
    blockSources: {
      schemaVersion: 1, demoOnly: true, source: 'controlled-integration-test', learnerId: id,
      curriculum: { dataset: data, learnerContexts: contexts, ...(selection === undefined ? {} : { selection }) }
    }
  }
}

function pipeline (source = input()) {
  const semantic = buildEdsBlockData(source)
  const populated = populateEdsBlockJson({ blockData: semantic })
  const rendered = renderEdsSections({ populatedBlocks: populated })
  return { semantic, populated, rendered }
}

function logical (id = 'DEMO_USER_002') {
  const source = input(id)
  return projectLearnerCurriculum({ learnerContext: source.learnerContext, ...source.blockSources.curriculum })
}

function fact (json, row, label) {
  return json.rows[row].cells[1].content[0].entries.find(entry => entry.label === label)
}

function freeze (value) {
  if (value !== null && typeof value === 'object') {
    Object.values(value).forEach(freeze)
    Object.freeze(value)
  }
  return value
}

describe('internal-only outline registry and page boundary', () => {
  it('registers complete backend stages without pretending frontend or planner readiness', () => {
    const descriptor = registry.getBlockByName(OUTLINE)
    expect(descriptor).toMatchObject({
      name: OUTLINE, category: 'personalized', plannerEligible: false, repeatable: false,
      renderingMode: 'backend-only', authoringContractStatus: 'backend-owned',
      sourcePaths: { directory: null, javascript: null, css: null, authoringDefinition: null },
      renderingReadiness: { frontend: 'not-implemented', runtimeDataContract: 'implemented', dataHandler: 'implemented', htmlRenderer: 'implemented' }
    })
    expect(registry.getRenderableBlocks().map(block => block.name)).toContain(OUTLINE)
    expect(registry.getPlannerEligibleBlocks().map(block => block.name)).not.toContain(OUTLINE)
    expect(registry.getBlockRegistry()).toHaveLength(20)
    expect(registry.getRenderableBlocks()).toHaveLength(13)
    for (const path of Object.values(descriptor.renderingReadiness.implementationPaths)) {
      expect(fs.existsSync(require('node:path').join(__dirname, '..', path))).toBe(true)
    }
  })

  it.each([
    { plannerEligible: true }, { category: 'content', plannerEligible: true }, { repeatable: true },
    { sourcePaths: { directory: null, javascript: 'future.js', css: null, authoringDefinition: null } }
  ])('rejects invalid outline descriptor policy %p', change => {
    const descriptors = registry.getBlockRegistry()
    Object.assign(descriptors.find(block => block.name === OUTLINE), change)
    expect(() => registry.validateBlockRegistry(descriptors)).toThrow()
  })

  it('accepts internal rendering but rejects planner output, repetition and seven occurrences', () => {
    expect(validateRenderingPlan({ schemaVersion: 1, blocks: [OUTLINE] }).blocks).toEqual([OUTLINE])
    expect(() => validateRenderingPlan({ schemaVersion: 1, blocks: [OUTLINE, OUTLINE] })).toThrow('non-repeatable')
    expect(() => validateRenderingPlan({ schemaVersion: 1, blocks: [OUTLINE, ...Array(6).fill('cards')] })).toThrow()
    expect(() => validateBlockPlan(JSON.stringify({ schemaVersion: 1, blocks: [OUTLINE] }))).toThrow()
    expect(() => validateMyHubPlan({ schemaVersion: 1, blocks: [OUTLINE] }, [OUTLINE])).toThrow()
    expect(() => validateMyHubPlan({ schemaVersion: 1, blocks: Array(6).fill('cards') }, ['cards'])).toThrow()
  })

  it('does not change ordinary source availability or the version-2 live page composition', async () => {
    const source = input()
    expect(resolveMyHubAvailability(source)).toEqual(resolveMyHubAvailability({ learnerContext: source.learnerContext }))
    const page = await buildMockLearnerPage({
      learnerId: source.learnerContext.learner.id,
      dependencies: {
        loadContext: () => ({ statusCode: 200, body: source.learnerContext }),
        blockSources: source.blockSources,
        plan: async () => ({ schemaVersion: 1, blocks: ['learning-stats'] })
      }
    })
    expect(page.schemaVersion).toBe(2)
    expect(page.optionalPlan.blocks).toEqual(['learning-stats'])
    expect(page.sections.map(section => section.block)).toEqual(['personalized-hero-carousel', 'learning-stats'])
    expect(Object.keys(page).sort()).toEqual(['demoOnly', 'omittedSections', 'optionalPlan', 'schemaVersion', 'sections', 'source'])
    await expect(buildMockLearnerPage({
      learnerId: source.learnerContext.learner.id,
      dependencies: {
        loadContext: () => ({ statusCode: 200, body: source.learnerContext }),
        plan: async () => ({ schemaVersion: 1, blocks: [OUTLINE] })
      }
    })).rejects.toThrow()
  })

  it('does not forward curriculum selections from public query, headers or body', async () => {
    const getPage = jest.fn().mockResolvedValue({ statusCode: 200, body: { routingProbe: true } })
    const server = createServer({ getPage })
    const dispatch = method => new Promise(resolve => {
      const request = Readable.from([JSON.stringify({ blockSources: input().blockSources })])
      Object.assign(request, {
        method,
        url: '/api/mock/learners/DEMO_USER_002/page?instanceId=programInstance:synthetic:DEMO_USER_002:marketo&curriculum=cohort-course-outline',
        headers: {
          host: '127.0.0.1:9081', origin: 'http://localhost:3000',
          'x-curriculum-instance': 'programInstance:synthetic:DEMO_USER_002:marketo'
        }
      })
      let status
      server.emit('request', request, {
        writeHead: code => { status = code },
        end: body => resolve({ status, body: JSON.parse(body) })
      })
    })
    try {
      expect((await dispatch('GET')).status).toBe(200)
      expect(getPage.mock.calls).toEqual([['DEMO_USER_002']])
      expect((await dispatch('POST')).status).toBe(405)
      expect(getPage).toHaveBeenCalledTimes(1)
    } finally {
      server.removeAllListeners()
    }
  })
})

describe('Phase 27 source-bound handler and full backend pipeline', () => {
  it.each([
    ['DEMO_USER_001', 'unavailable', 'program_instance_selection_required', 1],
    ['DEMO_USER_002', 'ready', null, 10], ['DEMO_USER_003', 'ready', null, 10],
    ['DEMO_USER_004', 'ready', null, 10], ['DEMO_USER_005', 'ready', null, 10],
    ['DEMO_USER_006', 'ready', null, 10], ['DEMO_USER_007', 'ready', null, 10],
    ['DEMO_USER_008', 'ready', null, 10], ['DEMO_USER_009', 'ready', null, 10],
    ['DEMO_USER_010', 'empty', 'no_program_enrollment', 1]
  ])('retains exact %s projection and row counts across independent stages', (id, status, reason, count) => {
    const source = input(id)
    const before = structuredClone(source)
    const { semantic, populated, rendered } = pipeline(source)
    const expected = projectLearnerCurriculum({ learnerContext: source.learnerContext, ...source.blockSources.curriculum })
    expect(semantic.sections[0]).toMatchObject({ block: OUTLINE, status: 'ready', data: { status, reason } })
    expect(semantic.sections[0].data).toEqual(expected)
    const json = populated.sections[0].blockJson
    expect(json.rows).toHaveLength(count)
    expect(json.rows.every(row => row.cells.length === 4)).toBe(true)
    expect(readCourseOutlineJson(json)).toEqual(expected)
    expect(() => validatePopulatedEdsJson(populated, semantic)).not.toThrow()
    expect(() => validateRenderedEdsSections(rendered, populated)).not.toThrow()
    expect(rendered.sections).toHaveLength(1)
    expect(rendered.omittedSections).toEqual([])
    expect(rendered.sections[0].html).not.toMatch(/<img|<picture|<button|<script|style=|on\w+=|href="#"/)
    expect(source).toEqual(before)
  })

  it.each([
    { instanceId: 'programInstance:synthetic:DEMO_USER_001:web' },
    { enrollmentId: 'DEMO_USER_001/learningProgram:demo-v2-web' }
  ])('honors exact trusted Developer selection %p without a new enrollment', selection => {
    const { semantic, populated } = pipeline(input('DEMO_USER_001', selection))
    expect(semantic.sections[0].data.context).toMatchObject({
      kind: 'learningProgram', id: 'learningProgram:demo-v2-web',
      instanceId: 'programInstance:synthetic:DEMO_USER_001:web', progressPercent: 57.5
    })
    expect(readCourseOutlineJson(populated.sections[0].blockJson).binding.enrollmentId).toBe('DEMO_USER_001/learningProgram:demo-v2-web')
  })

  it('renders exact legacy unavailable metadata without manufacturing curriculum rows', () => {
    const { semantic, populated, rendered } = pipeline(input('DEMO_USER_001', { enrollmentId: 'DEMO_USER_001/learningProgram:170593' }))
    expect(semantic.sections[0].data).toMatchObject({
      status: 'unavailable', reason: 'program_membership_unavailable', curriculum: null,
      context: { instanceId: null, progressPercent: 0 }
    })
    expect(populated.sections[0].blockJson.rows).toHaveLength(1)
    expect(rendered.sections[0].html).toContain('<strong>Progress (%):</strong> 0')
    expect(rendered.sections[0].html).toContain('<strong>Curriculum available:</strong> false')
  })

  it('requires exact selection across multiple controlled valid instances of one enrollment', () => {
    const data = structuredClone(dataset)
    const instance = structuredClone(data.programInstances[2])
    const curriculum = structuredClone(data.curricula[2])
    instance.id += '-second'
    instance.curriculumId += '-second'
    curriculum.id = instance.curriculumId
    curriculum.programInstanceId = instance.id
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
    expect(pipeline(input('DEMO_USER_003', undefined, data)).semantic.sections[0].data)
      .toMatchObject({ status: 'unavailable', reason: 'program_instance_selection_required' })
    const result = pipeline(input('DEMO_USER_003', { instanceId: instance.id }, data))
    expect(result.semantic.sections[0].data).toMatchObject({ status: 'ready', curriculum: { id: curriculum.id } })
    expect(result.populated.sections[0].blockJson.rows).toHaveLength(10)
  })

  it('omits only an absent injected source with its indexed blocked reason', () => {
    const source = input()
    delete source.blockSources
    const { semantic, populated, rendered } = pipeline(source)
    expect(semantic.sections[0]).toEqual({ block: OUTLINE, status: 'blocked', reason: 'curriculum_source_unavailable', data: null })
    expect(populated.sections[0]).not.toHaveProperty('blockJson')
    expect(rendered.sections).toEqual([])
    expect(rendered.omittedSections).toEqual([{ planIndex: 0, block: OUTLINE, status: 'blocked', reason: 'curriculum_source_unavailable' }])
  })

  it('renders a controlled known-empty curriculum without a fake section or CTA', () => {
    const data = structuredClone(dataset)
    data.curricula[1].sections = []
    const { semantic, populated, rendered } = pipeline(input('DEMO_USER_002', undefined, data))
    expect(semantic.sections[0].data).toMatchObject({ status: 'empty', reason: 'no_curriculum_sections', curriculum: { sections: [] } })
    expect(populated.sections[0].blockJson.rows).toHaveLength(1)
    expect(rendered.sections[0].html).not.toContain('<h3>')
  })

  it.each([
    { instanceId: 'programInstance:synthetic:DEMO_USER_003:workfront' },
    { enrollmentId: 'DEMO_USER_003/learningProgram:demo-v2-workfront-collaboration' },
    { instanceId: 'missing' }, {}, null
  ])('rejects invalid or foreign selection %p before rendering', selection => {
    expect(() => pipeline(input('DEMO_USER_002', selection))).toThrow()
  })

  it('rejects invalid dataset and wrong source learner without successful empty fallback', () => {
    const data = structuredClone(dataset)
    data.curricula[8].sections[0].lessons[0].progressPercent = 101
    expect(() => pipeline(input('DEMO_USER_002', undefined, data))).toThrow()
    const source = input()
    source.blockSources.learnerId = 'DEMO_USER_001'
    expect(() => pipeline(source)).toThrow()
  })

  it('rejects an unknown selected learner without borrowing another source context', () => {
    const source = input('DEMO_USER_010')
    source.learnerContext = structuredClone(source.learnerContext)
    source.learnerContext.learner.id = 'DEMO_USER_999'
    source.blockSources.learnerId = 'DEMO_USER_999'
    expect(() => pipeline(source)).toThrow()
  })

  it('rejects altered handler output even when its independent logical shape is valid', () => {
    const handlers = getBlockDataHandlers()
    handlers[OUTLINE] = source => {
      const result = buildCourseOutlineData(source)
      result.data.curriculum.sections[1].progressPercent = 36
      return result
    }
    expect(() => buildEdsBlockData(input(), { getHandlers: () => handlers })).toThrow('exact selected')
  })

  it('keeps unknown children, zero and null distinct without progress aggregation', () => {
    const { semantic, populated } = pipeline(input('DEMO_USER_008'))
    expect(readCourseOutlineJson(populated.sections[0].blockJson).curriculum.sections[3].lessons).toBeNull()
    expect(semantic.sections[0].data.curriculum.sections[1]).toMatchObject({ progressPercent: 35 })
    expect(semantic.sections[0].data.curriculum.sections[1].lessons.map(item => item.progressPercent)).toEqual([20, 70])
    const json = pipeline(input('DEMO_USER_003')).populated.sections[0].blockJson
    expect(fact(json, 0, 'Progress (%)').value).toBe(0)
    expect(fact(json, 2, 'Progress (%)').value).toBe(0)
    expect(fact(json, 3, 'Progress (%)').value).toBeNull()
    expect(json.rows[0].cells[3].content).toEqual([])
  })

  it('is deterministic and detached with frozen inputs and no source/network reads', () => {
    const source = freeze(structuredClone(input()))
    const read = jest.spyOn(fs, 'readFileSync').mockImplementation(() => { throw new Error('No stage reads') })
    const fetch = jest.spyOn(global, 'fetch').mockImplementation(() => { throw new Error('No provider calls') })
    const first = pipeline(source)
    const second = pipeline(source)
    expect(second).toEqual(first)
    first.semantic.sections[0].data.curriculum.sections[0].title = 'Changed returned output'
    expect(pipeline(source)).toEqual(second)
    expect(read).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })
})

describe('strict independent logical and populated validation', () => {
  it.each([
    ['status', data => { data.status = 'loading' }],
    ['provenance', data => { data.provenance.sourceVersion = 2 }],
    ['cohort alias', data => { data.context.kind = 'cohort' }],
    ['binding', data => { data.binding.learnerId = 'DEMO_USER_001' }],
    ['curriculum instance', data => { data.curriculum.instanceId = 'programInstance:synthetic:other' }],
    ['section parent', data => { data.curriculum.sections[0].curriculumId = 'curriculum:synthetic:other' }],
    ['item parent', data => { data.curriculum.sections[0].lessons[0].sectionId = data.curriculum.sections[1].id }],
    ['duplicate ID', data => { data.curriculum.sections[1].id = data.curriculum.sections[0].id }],
    ['duplicate position', data => { data.curriculum.sections[1].order = 1 }],
    ['unknown field', data => { data.curriculum.sections[0].unexpected = true }],
    ['unknown status', data => { data.curriculum.sections[0].status = 'STARTED' }],
    ['progress string', data => { data.curriculum.sections[0].progressPercent = '100' }],
    ['progress contradiction', data => { data.curriculum.sections[0].progressPercent = 50 }],
    ['progress nonfinite', data => { data.curriculum.sections[0].progressPercent = NaN }],
    ['missing nullable field', data => { delete data.curriculum.sections[0].progressPercent }],
    ['wrong progress source', data => { data.curriculum.sections[0].progressEvidence.sourceRecordId = data.curriculum.id }],
    ['invented average', data => { data.curriculum.sections[1].progressEvidence.ruleId = 'child-mean' }],
    ['null made numeric', data => { data.curriculum.sections[0].lessons[1].progressPercent = 100 }],
    ['invalid date', data => { data.context.startDate = '2026-02-30' }],
    ['duplicate LO', data => { data.curriculum.sections[1].lessons[0].loId = data.curriculum.sections[0].lessons[0].loId; data.curriculum.sections[1].lessons[0].loRelation = 'related' }]
  ])('rejects logical %s tampering', (label, change) => {
    const data = logical()
    change(data)
    expect(() => validateCourseOutlineData(data)).toThrow(LearningBlockError)
  })

  it.each([
    ['header heading level', json => { json.rows[0].cells[0].content[0].level = 1 }],
    ['section heading level', json => { json.rows[1].cells[0].content[0].level = 4 }],
    ['item heading level', json => { json.rows[2].cells[0].content[0].level = 3 }],
    ['cell arity', json => { json.rows[1].cells.pop() }],
    ['extra cell', json => { json.rows[0].cells.push({ content: [] }) }],
    ['missing row', json => { json.rows.splice(2, 1) }],
    ['extra row', json => { json.rows.push(structuredClone(json.rows[1])) }],
    ['reordered rows', json => { [json.rows[2], json.rows[3]] = [json.rows[3], json.rows[2]] }],
    ['unknown fact', json => { fact(json, 0, 'Context title').label = 'Cohort title' }],
    ['duplicate fact', json => { json.rows[1].cells[1].content[0].entries.push(structuredClone(fact(json, 1, 'State'))) }],
    ['missing null fact', json => { json.rows[3].cells[1].content[0].entries = json.rows[3].cells[1].content[0].entries.filter(entry => entry.label !== 'Progress (%)') }],
    ['typed boolean', json => { fact(json, 0, 'Context available').value = true }],
    ['unknown child detail', json => { fact(json, 1, 'Lessons available').value = 'false' }],
    ['child identity', json => { json.rows[0].cells[2].content[0].entries[0].id = 'section:synthetic:other' }],
    ['parent identity', json => { fact(json, 2, 'Parent section ID').value = 'section:synthetic:other' }],
    ['opaque JSON content', json => { json.rows[2].cells[2].content = [{ type: 'json', value: '{}' }] }]
  ])('rejects populated %s without repopulating', (label, change) => {
    const json = populateCourseOutlineBlock(logical())
    change(json)
    expect(() => readCourseOutlineJson(json)).toThrow(LearningBlockError)
  })

  it.each(['title', 'status', 'progress'])('rejects shaped-but-source-altered populated %s', changed => {
    const { semantic, populated } = pipeline()
    const json = populated.sections[0].blockJson
    if (changed === 'title') json.rows[1].cells[0].content[0].text = 'Altered source title'
    if (changed === 'progress') fact(json, 4, 'Progress (%)').value = 36
    if (changed === 'status') {
      fact(json, 9, 'State').value = 'COMPLETED'
      fact(json, 9, 'Source state').value = 'COMPLETED'
      fact(json, 9, 'State label').value = 'Completed'
    }
    expect(() => validatePopulatedBlocks(populated)).not.toThrow()
    expect(() => validatePopulatedEdsJson(populated, semantic)).toThrow('exact source')
  })

  it('rejects corrupt injected population before any HTML output', () => {
    const { semantic } = pipeline()
    const populators = getBlockPopulators()
    populators[OUTLINE] = data => {
      const json = populateCourseOutlineBlock(data)
      json.rows[1].cells[0].content[0].text = 'Injected alternate title'
      return json
    }
    expect(() => populateEdsBlockJson({ blockData: semantic }, { getPopulators: () => populators })).toThrow('exact source')
  })
})

describe('escaped raw EDS and independent exact HTML validation', () => {
  it('uses only four-cell H2/H3/H4 rows, exact facts and plain child-ID lists', () => {
    const { populated, rendered } = pipeline()
    const html = rendered.sections[0].html
    expect(html.startsWith('<div><div class="cohort-course-outline">')).toBe(true)
    expect((html.match(/<h2>/g) || [])).toHaveLength(1)
    expect((html.match(/<h3>/g) || [])).toHaveLength(4)
    expect((html.match(/<h4>/g) || [])).toHaveLength(5)
    expect(html).toContain('<strong>Curriculum title:</strong> Demo marketing operations practice curriculum')
    expect(html).toContain('<strong>Progress (%):</strong></p>')
    expect(html).toContain('<strong>Progress (%):</strong> 0</p>')
    expect(html).toContain('<strong>Row kind:</strong> lesson')
    expect(() => validateRenderedEdsSections(rendered, populated)).not.toThrow()
  })

  it('escapes all five special characters as text, not source HTML', () => {
    const data = logical()
    data.curriculum.sections[0].title = 'Controlled & < > " \' text'
    const json = populateCourseOutlineBlock(data)
    const html = renderCourseOutlineBlock(json)
    expect(html).toContain('<h3>Controlled &amp; &lt; &gt; &quot; &#39; text</h3>')
    const populated = { schemaVersion: 1, demoOnly: true, source: 'synthetic-demo', sections: [{ block: OUTLINE, status: 'ready', blockJson: json }] }
    expect(() => validateRenderedEdsSections({
      schemaVersion: 1, demoOnly: true, source: 'synthetic-demo',
      sections: [{ planIndex: 0, block: OUTLINE, html: `<div>${html}</div>` }], omittedSections: []
    }, populated)).not.toThrow()
  })

  it.each([
    ['script', html => html.replace('<h3>', '<script>bad</script><h3>')],
    ['event', html => html.replace('<h3>', '<h3 onclick="bad()">')],
    ['style', html => html.replace('<h3>', '<h3 style="color:red">')],
    ['image', html => html.replace('<h3>', '<img src="/image.png" alt="fake"><h3>')],
    ['block name', html => html.replace('class="cohort-course-outline"', 'class="learning-path"')],
    ['wrong header level', html => html.replace('<h2>', '<h1>').replace('</h2>', '</h1>')],
    ['unknown fact', html => html.replace('Context title:', 'Cohort title:')],
    ['altered title', html => html.replace('Demo orientation</h3>', 'Alternate title</h3>')],
    ['altered progress', html => html.replace('Progress (%):</strong> 35', 'Progress (%):</strong> 36')],
    ['null zero', html => html.replace('Progress (%):</strong></p>', 'Progress (%):</strong> 0</p>')],
    ['unknown entity', html => html.replace('Demo orientation</h3>', '&evil;</h3>')],
    ['unescaped ampersand', html => html.replace('Demo orientation</h3>', 'Raw & text</h3>')],
    ['extra row', html => html.replace('</div></div>', '<div><div>extra</div></div></div></div>')]
  ])('rejects raw %s mutation independently of the renderer', (label, change) => {
    const { populated, rendered } = pipeline()
    rendered.sections[0].html = change(rendered.sections[0].html)
    expect(() => validateRenderedEdsSections(rendered, populated)).toThrow()
  })

  it.each([
    '#', '#section', '//other.test', 'https://other.test/path', 'javascript:bad', '/unsafe path', '/route#part',
    '/approved?access_token=synthetic-test', '/approved?%61ccess_token=synthetic-test'
  ])(
    'rejects unsafe/unapproved navigation %p', href => {
      const data = logical()
      data.context.action = { href, label: 'See courses' }
      expect(() => populateCourseOutlineBlock(data)).toThrow()
    })

  it('renders only a controlled approved internal action and rejects destination tampering', () => {
    const data = logical()
    data.context.action = { href: '/approved-course-view?label=one&mode=two', label: 'See courses' }
    const json = populateCourseOutlineBlock(data)
    const populated = { schemaVersion: 1, demoOnly: true, source: 'synthetic-demo', sections: [{ block: OUTLINE, status: 'ready', blockJson: json }] }
    const output = renderEdsSections({ populatedBlocks: populated })
    expect(output.sections[0].html).toContain('href="/approved-course-view?label=one&amp;mode=two"')
    output.sections[0].html = output.sections[0].html.replace('label=one', 'label=other')
    expect(() => validateRenderedEdsSections(output, populated)).toThrow('supplied destination')
  })

  it('fails closed when a renderer injects extra content or truncates the source', () => {
    const { populated } = pipeline()
    const renderers = getBlockRenderers()
    renderers[OUTLINE] = json => renderCourseOutlineBlock(json).replace('<h4>', '<script>bad</script><h4>')
    expect(() => renderEdsSections({ populatedBlocks: populated }, { getRenderers: () => renderers })).toThrow()
  })

  it('rejects structurally valid raw rows reordered by an injected renderer', () => {
    const { populated, rendered } = pipeline()
    const html = rendered.sections[0].html
    const first = html.indexOf('<div><div><h4>')
    const second = html.indexOf('<div><div><h4>', first + 1)
    const end = html.indexOf('<div><div><h3>', second + 1)
    expect(first > 0 && second > first && end > second).toBe(true)
    rendered.sections[0].html = html.slice(0, first) + html.slice(second, end) + html.slice(first, second) + html.slice(end)
    expect(() => validateRenderedEdsSections(rendered, populated)).toThrow()
  })
})
