const fs = require('node:fs')
const registry = require('../actions/eds-block-registry/registry')
const gemini = require('../actions/shared/gemini')
const { renderEdsSections } = require('../actions/eds-html-renderer/service')
const { renderCardsBlock, renderColumnsBlock, renderHeroBlock, getBlockRenderers } = require('../actions/eds-html-renderer/renderers')
const { escapeHtmlText, displayFactValue } = require('../actions/eds-html-renderer/escape')
const { validateRenderedEdsSections, EdsHtmlRenderError } = require('../actions/eds-html-renderer/validation')
const { populateEdsBlockJson } = require('../actions/eds-block-populator/service')
const { validatePopulatedBlocks } = require('../actions/eds-block-populator/validation')

function populatedFor (persona = 'developer', blocks = ['cards', 'columns', 'hero']) {
  const items = persona === 'business' ? [] : persona === 'manager' ? [
    { loId: 'course:16059668', title: 'Adobe Workfront Part 2 - 09OD', description: 'Adobe Workfront Part 2 - OD', type: 'course', state: 'COMPLETED', progressPercent: 100 }
  ] : [
    { loId: 'course:17048545', title: 'VILT A1 - Build Content Fragments', description: '', type: 'course', state: 'STARTED', progressPercent: 40 },
    { loId: 'course:17048547', title: 'VILT A2 - Build Content Fragments', description: 'Synthetic description', type: 'course', state: 'COMPLETED', progressPercent: 100 },
    { loId: 'learningProgram:170593', title: 'LP Build Content Fragments', description: 'Synthetic description', type: 'learningProgram', state: 'ENROLLED', progressPercent: 0 }
  ]
  const courseItems = items.filter(item => item.type === 'course')
  const programItems = items.filter(item => item.type === 'learningProgram')
  const summary = (records, catalogTotal) => ({
    catalogTotal, activityTotal: records.length,
    enrolled: records.filter(item => item.state === 'ENROLLED').length,
    started: records.filter(item => item.state === 'STARTED').length,
    completed: records.filter(item => item.state === 'COMPLETED').length
  })
  const data = {
    cards: items.length ? { status: 'ready', data: { items } } : { status: 'empty', reason: 'no_learner_activity', data: { items: [] } },
    columns: { status: 'ready', data: { courses: summary(courseItems, 19), learningPrograms: summary(programItems, 9), overall: summary(items, 28) } },
    hero: { status: 'ready', data: { personaId: persona, jobRole: persona[0].toUpperCase() + persona.slice(1), interests: ['AEM'], simulatedSkills: ['AEM'] } }
  }
  return populateEdsBlockJson({
    blockData: { schemaVersion: 1, demoOnly: true, source: 'synthetic-demo', sections: blocks.map(block => ({ block, ...data[block] })) }
  })
}

afterEach(() => jest.restoreAllMocks())

describe('raw EDS HTML rendering', () => {
  it('renders a single Manager course with exact raw section/row/body nesting and source facts', () => {
    const output = renderEdsSections({ populatedBlocks: populatedFor('manager', ['cards']) })
    expect(output).toEqual({
      schemaVersion: 1, demoOnly: true, source: 'synthetic-demo',
      sections: [{
        planIndex: 0, block: 'cards',
        html: '<div><div class="cards"><div><div><h3>Adobe Workfront Part 2 - 09OD</h3><p>Adobe Workfront Part 2 - OD</p><p><strong>Learning object ID:</strong> course:16059668</p><p><strong>Type:</strong> course</p><p><strong>State:</strong> COMPLETED</p><p><strong>Progress (%):</strong> 100</p></div></div></div></div>'
      }],
      omittedSections: []
    })
  })

  it('renders all Developer course/program cards with titles, descriptions and exact numeric progress', () => {
    const populatedBlocks = populatedFor('developer', ['cards'])
    const output = renderEdsSections({ populatedBlocks })
    const html = output.sections[0].html
    expect(html.match(/<div><div><h3>/g)).toHaveLength(3)
    expect(html).toContain('<h3>VILT A1 - Build Content Fragments</h3><p></p>')
    expect(html).toContain('<h3>LP Build Content Fragments</h3><p>Synthetic description</p>')
    expect(html).toContain('<p><strong>Type:</strong> learningProgram</p>')
    expect(html).toContain('<p><strong>State:</strong> ENROLLED</p><p><strong>Progress (%):</strong> 0</p>')
    expect(html).toContain('<p><strong>Progress (%):</strong> 40</p>')
    expect(html).not.toMatch(/<(?:img|a|picture|script|style|iframe)\b|style=|data-/)
    expect(() => validateRenderedEdsSections(output, populatedBlocks)).not.toThrow()
  })

  it('omits only an absent optional Cards description without dropping facts', () => {
    const populatedBlocks = populatedFor('manager', ['cards'])
    populatedBlocks.sections[0].blockJson.rows[0].cells[0].content.splice(1, 1)
    const html = renderEdsSections({ populatedBlocks }).sections[0].html
    expect(html).toContain('<h3>Adobe Workfront Part 2 - 09OD</h3><p><strong>Learning object ID:</strong>')
    expect(html).not.toContain('<p>Adobe Workfront Part 2 - OD</p>')
  })

  it('renders one Columns row with exactly three summary cells and truthful Business zero counts', () => {
    const output = renderEdsSections({ populatedBlocks: populatedFor('business', ['columns']) })
    expect(output.sections[0].html).toBe(
      '<div><div class="columns"><div>' +
      '<div><h3>Course activity</h3><p><strong>Catalog total:</strong> 19</p><p><strong>Activity total:</strong> 0</p><p><strong>ENROLLED:</strong> 0</p><p><strong>STARTED:</strong> 0</p><p><strong>COMPLETED:</strong> 0</p></div>' +
      '<div><h3>Learning-program activity</h3><p><strong>Catalog total:</strong> 9</p><p><strong>Activity total:</strong> 0</p><p><strong>ENROLLED:</strong> 0</p><p><strong>STARTED:</strong> 0</p><p><strong>COMPLETED:</strong> 0</p></div>' +
      '<div><h3>Overall activity</h3><p><strong>Catalog total:</strong> 28</p><p><strong>Activity total:</strong> 0</p><p><strong>ENROLLED:</strong> 0</p><p><strong>STARTED:</strong> 0</p><p><strong>COMPLETED:</strong> 0</p></div>' +
      '</div></div></div>'
    )
    expect(output.sections[0].html).not.toContain('columns-3-cols')
  })

  it('renders profile-only Hero H2/facts in one raw row/cell without H1, image, CTA or shell', () => {
    const output = renderEdsSections({ populatedBlocks: populatedFor('business', ['hero']) })
    expect(output.sections[0].html).toBe(
      '<div><div class="hero"><div><div><h2>Business</h2><p><strong>Persona:</strong> business</p><p><strong>Interests:</strong> AEM</p><p><strong>Simulated skills:</strong> AEM</p></div></div></div></div>'
    )
    expect(output.sections[0].html).not.toMatch(/<(?:h1|img|a|main|header|footer|html|body)\b/)
  })

  it('omits absent Hero skills and displays an empty source array without filler', () => {
    const populatedBlocks = populatedFor('developer', ['hero'])
    const entries = populatedBlocks.sections[0].blockJson.text[1].entries
    entries.pop()
    entries[1].value = []
    const html = renderEdsSections({ populatedBlocks }).sections[0].html
    expect(html).toContain('<p><strong>Interests:</strong> </p>')
    expect(html).not.toContain('Simulated skills')
  })

  it('preserves all ready occurrence indexes, including repeated blocks and non-Hero-first order', () => {
    const populatedBlocks = populatedFor('developer', ['columns', 'cards', 'hero', 'cards'])
    const output = renderEdsSections({ populatedBlocks })
    expect(output.sections.map(({ planIndex, block }) => ({ planIndex, block }))).toEqual([
      { planIndex: 0, block: 'columns' }, { planIndex: 1, block: 'cards' },
      { planIndex: 2, block: 'hero' }, { planIndex: 3, block: 'cards' }
    ])
    expect(output.sections[1].html).toBe(output.sections[3].html)
  })

  it('records empty/blocked omissions with original indexes and leaves remaining render order unchanged', () => {
    const populatedBlocks = populatedFor('business', ['cards', 'hero', 'columns', 'cards'])
    populatedBlocks.sections[1] = { block: 'hero', status: 'blocked', reason: 'required_source_unavailable' }
    const output = renderEdsSections({ populatedBlocks })
    expect(output.sections.map(({ planIndex, block }) => ({ planIndex, block }))).toEqual([{ planIndex: 2, block: 'columns' }])
    expect(output.omittedSections).toEqual([
      { planIndex: 0, block: 'cards', status: 'empty', reason: 'no_learner_activity' },
      { planIndex: 1, block: 'hero', status: 'blocked', reason: 'required_source_unavailable' },
      { planIndex: 3, block: 'cards', status: 'empty', reason: 'no_learner_activity' }
    ])
  })

  it('returns no fallback when all sections are empty or blocked', () => {
    const populatedBlocks = populatedFor('business', ['cards', 'hero', 'cards'])
    populatedBlocks.sections[1] = { block: 'hero', status: 'blocked', reason: 'learner_profile_unavailable' }
    const output = renderEdsSections({ populatedBlocks })
    expect(output.sections).toEqual([])
    expect(output.omittedSections).toHaveLength(3)
    expect(output.omittedSections.map(section => section.planIndex)).toEqual([0, 1, 2])
    expect(() => validateRenderedEdsSections(output, populatedBlocks)).not.toThrow()
  })

  it('requires complete eligible renderer coverage, protects mappings, and does not call omitted renderers', () => {
    const mapping = Object.fromEntries(Object.entries(getBlockRenderers()).map(([name, fn]) => [name, jest.fn(fn)]))
    expect(Object.keys(mapping).sort()).toEqual(registry.getRenderableBlocks().map(block => block.name).sort())
    const populatedBlocks = populatedFor('business', ['cards', 'columns'])
    renderEdsSections({ populatedBlocks }, { getRenderers: () => mapping })
    expect(mapping.cards).not.toHaveBeenCalled()
    expect(mapping.columns).toHaveBeenCalledTimes(1)
    expect(mapping.hero).not.toHaveBeenCalled()
    delete mapping.hero
    expect(typeof getBlockRenderers().hero).toBe('function')
    expect(() => renderEdsSections({ populatedBlocks }, { getRenderers: () => mapping })).toThrow('Missing HTML renderer for hero')
  })

  it('rejects invalid renderer mappings and sanitizes unexpected renderer failures', () => {
    const populatedBlocks = populatedFor()
    expect(() => renderEdsSections({ populatedBlocks }, { getRenderers: () => ({ ...getBlockRenderers(), header: renderHeroBlock }) }))
      .toThrow('registry-renderable')
    expect(() => renderEdsSections({ populatedBlocks }, { getRenderers: () => ({ ...getBlockRenderers(), cards: () => ({}) }) }))
      .toThrow('must return HTML text')
    expect(() => renderEdsSections({ populatedBlocks }, { getRenderers: () => ({
      ...getBlockRenderers(), cards: () => { throw new Error('private credential or path') }
    }) })).toThrow('cards HTML renderer failed')
  })

  it('is deterministic, returns isolated results, and does not mutate inputs or perform I/O', () => {
    const populatedBlocks = populatedFor()
    const before = structuredClone(populatedBlocks)
    const read = jest.spyOn(fs, 'readFileSync').mockImplementation(() => { throw new Error('Unexpected file read') })
    const fetch = jest.spyOn(global, 'fetch').mockImplementation(() => { throw new Error('Unexpected external request') })
    const client = jest.spyOn(gemini, 'createGeminiClient').mockImplementation(() => { throw new Error('Unexpected Gemini client') })
    try {
      const first = renderEdsSections({ populatedBlocks })
      const second = renderEdsSections({ populatedBlocks })
      expect(second).toEqual(first)
      first.sections[0].html = 'Changed output'
      expect(second.sections[0].html).not.toBe('Changed output')
      expect(populatedBlocks).toEqual(before)
      expect(read).not.toHaveBeenCalled()
      expect(fetch).not.toHaveBeenCalled()
      expect(client).not.toHaveBeenCalled()
    } finally {
      read.mockRestore()
      fetch.mockRestore()
      client.mockRestore()
    }
  })
})

describe('text escaping and fixed-template safety', () => {
  it.each([
    ['A & B', 'A &amp; B'],
    ['<tag>', '&lt;tag&gt;'],
    ['"quoted"', '&quot;quoted&quot;'],
    ["Learner's text", 'Learner&#39;s text'],
    ['<script>alert("x")</script>', '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;'],
    ['<img src=x onerror="alert(1)">', '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;'],
    ['&lt;script&gt;', '&amp;lt;script&amp;gt;'],
    [40, '40'],
    [0, '0']
  ])('escapes dynamic text %p', (value, expected) => {
    expect(escapeHtmlText(value)).toBe(expected)
  })

  it.each([undefined, null, {}, [], NaN, Infinity])('rejects unsupported text values %p', value => {
    expect(() => escapeHtmlText(value)).toThrow('string or finite number')
  })

  it('escapes each array entry before applying the explicit comma-separated display rule', () => {
    expect(displayFactValue(['A & B', '<x>', '"C"', "D's"])).toBe('A &amp; B, &lt;x&gt;, &quot;C&quot;, D&#39;s')
    expect(displayFactValue([])).toBe('')
  })

  it('escapes quotes, ampersands and entity-like text through the complete validated service', () => {
    const populatedBlocks = populatedFor('developer', ['hero'])
    populatedBlocks.sections[0].blockJson.text[0].text = 'Developer & "Author"'
    populatedBlocks.sections[0].blockJson.text[1].entries[1].value = ["Learner's interest", '&lt;script&gt;']
    const output = renderEdsSections({ populatedBlocks })
    expect(output.sections[0].html).toContain('<h2>Developer &amp; &quot;Author&quot;</h2>')
    expect(output.sections[0].html).toContain('Learner&#39;s interest, &amp;lt;script&amp;gt;')
    expect(() => validateRenderedEdsSections(output, populatedBlocks)).not.toThrow()
  })

  it('independently escapes markup-like text in low-level templates even though the service rejects it upstream', () => {
    const populatedBlocks = populatedFor('manager', ['cards', 'columns', 'hero'])
    const payload = '<img src=x onerror="alert(1)">'
    const cards = populatedBlocks.sections[0].blockJson
    cards.rows[0].cells[0].content[0].text = payload
    const hero = populatedBlocks.sections[2].blockJson
    hero.text[0].text = '<script>alert(1)</script>'
    hero.text[1].entries[1].value = ['A & B', '<iframe>']
    expect(renderCardsBlock(cards)).toContain('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;')
    expect(renderHeroBlock(hero)).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(renderHeroBlock(hero)).toContain('A &amp; B, &lt;iframe&gt;')
    expect(renderColumnsBlock(populatedBlocks.sections[1].blockJson)).not.toContain('<script')
    expect(() => renderEdsSections({ populatedBlocks })).toThrow('markup or URL')
  })

  it('does not permit content types or levels to choose arbitrary tag names', () => {
    const populatedBlocks = populatedFor('manager', ['cards'])
    const content = populatedBlocks.sections[0].blockJson.rows[0].cells[0].content
    content[0].level = 'script'
    expect(renderCardsBlock(populatedBlocks.sections[0].blockJson)).toContain('<h3>')
    expect(() => renderEdsSections({ populatedBlocks })).toThrow('heading type or level')
    content[0].type = 'script'
    expect(() => renderCardsBlock(populatedBlocks.sections[0].blockJson)).toThrow('Unsupported EDS rendering content type')
  })
})

describe('standalone Phase 8 input and rendered output validation', () => {
  it.each([undefined, null, {}, { populatedBlocks: {} }, { populatedBlocks: populatedFor(), extra: true }])('rejects invalid service input %#', input => {
    expect(() => renderEdsSections(input)).toThrow()
  })

  it.each([
    value => { value.schemaVersion = 2 },
    value => { value.demoOnly = false },
    value => { value.source = 'live-data' },
    value => { value.sections[0].block = 'unknown-block' },
    value => { value.sections[0].block = 'header' },
    value => { value.sections[0].status = 'unsupported' },
    value => { value.sections[0].extra = 'unvalidated' },
    value => { value.sections[0].blockJson.rows[0].cells.push({ content: [] }) },
    value => { value.sections[0].blockJson.rows[0].cells[0].content[2].entries[3].value = '40' },
    value => { value.sections[0].blockJson.rows[0].cells[0].content[2].entries[2].value = 'PAUSED' },
    value => { value.sections[1].blockJson.rows[0].cells.pop() },
    value => { value.sections[1].blockJson.rows[0].cells[0].content[1].entries[0].value = -1 },
    value => { value.sections[1].blockJson.rows[0].cells[2].content[1].entries[4].value = 99 },
    value => { value.sections[2].blockJson.text[0].level = 1 },
    value => { value.sections[2].blockJson.image = 'https://example.test/image.png' },
    value => { value.sections[2].blockJson.text[1].entries[1].value = ['https://example.test/asset'] }
  ])('rejects malformed populated JSON without reconstructing prior context %#', change => {
    const populatedBlocks = populatedFor()
    change(populatedBlocks)
    expect(() => validatePopulatedBlocks(populatedBlocks)).toThrow()
    expect(() => renderEdsSections({ populatedBlocks })).toThrow()
  })

  it.each(['footer', 'fragment', 'pl-todays-plan', 'pl-cohort-readiness', 'pl-my-priorities', 'pl-recommended'])('rejects ineligible %s', block => {
    const populatedBlocks = populatedFor()
    populatedBlocks.sections[0].block = block
    expect(() => renderEdsSections({ populatedBlocks })).toThrow('not planner-eligible')
  })

  it('preserves the existing Phase 6 repetition policy and six-instance limit', () => {
    const populatedBlocks = populatedFor('manager', Array(6).fill('cards'))
    expect(renderEdsSections({ populatedBlocks }).sections).toHaveLength(6)
    populatedBlocks.sections.push(structuredClone(populatedBlocks.sections[0]))
    expect(() => renderEdsSections({ populatedBlocks })).toThrow('1 to 6 instances')
    populatedBlocks.sections.pop()
    const lookup = registry.getBlockByName
    jest.spyOn(registry, 'getBlockByName').mockImplementation(name => ({ ...lookup(name), repeatable: false }))
    expect(() => renderEdsSections({ populatedBlocks })).toThrow('not repeatable')
  })

  it.each([
    html => html.replace('class="cards"', 'class="hero"'),
    html => html.replace('class="cards"', 'class="cards extra"'),
    html => html.replace('<div><div><h3>', '<div onclick="alert(1)"><div><h3>'),
    html => html.replace('<h3>', '<h3 style="color:red">'),
    html => `<main>${html}</main>`,
    html => `<html>${html}</html>`,
    html => html + '<script>alert(1)</script>',
    html => html + '<!-- unsupported -->',
    html => html.replace('<p>Adobe Workfront Part 2 - OD</p>', '<p><a href="https://example.test">Link</a></p>'),
    html => html.replace('<p>Adobe Workfront Part 2 - OD</p>', '<img src="https://example.test/image.png">'),
    html => html.replace('</strong>', '</p>'),
    html => html.slice(0, -6),
    html => html.replace('<div><div class="cards">', '<div><div><div class="cards">'),
    html => html.replace('COMPLETED', 'STARTED'),
    html => html.replace('100</p>', '20</p>'),
    html => html.replace('</h3>', '</h3><p>Invented content</p>'),
    html => html.replace('Adobe Workfront', 'Adobe & Workfront'),
    html => html.replace('Adobe Workfront', 'Adobe "Workfront"'),
    html => html.replace('Adobe Workfront', "Adobe's Workfront")
  ])('rejects unsafe tags/attributes, bad nesting, altered values or unescaped text %#', change => {
    const populatedBlocks = populatedFor('manager', ['cards'])
    const output = renderEdsSections({ populatedBlocks })
    output.sections[0].html = change(output.sections[0].html)
    expect(() => validateRenderedEdsSections(output, populatedBlocks)).toThrow(EdsHtmlRenderError)
  })

  it('detects invalid HTML from an injected renderer rather than treating it as success', () => {
    const populatedBlocks = populatedFor('manager', ['cards'])
    const mapping = { ...getBlockRenderers(), cards: () => '<div class="cards"><script>alert(1)</script></div>' }
    expect(() => renderEdsSections({ populatedBlocks }, { getRenderers: () => mapping })).toThrow('unsupported tag')
  })

  it('requires exact rendered and omitted occurrence records, metadata and reasons', () => {
    const populatedBlocks = populatedFor('business', ['cards', 'hero', 'columns', 'cards'])
    const mutations = [
      output => { output.schemaVersion = 2 },
      output => { output.extra = true },
      output => { output.sections.reverse() },
      output => { output.sections[0].planIndex = 0 },
      output => { output.sections[0].extra = true },
      output => { output.omittedSections[0].reason = 'invented_reason' },
      output => { output.omittedSections[0].status = 'blocked' },
      output => { output.omittedSections[0].html = '<div></div>' },
      output => { output.omittedSections.pop() },
      output => { output.sections.push(structuredClone(output.sections[0])) }
    ]
    for (const change of mutations) {
      const output = renderEdsSections({ populatedBlocks })
      change(output)
      expect(() => validateRenderedEdsSections(output, populatedBlocks)).toThrow(EdsHtmlRenderError)
    }
  })
})
