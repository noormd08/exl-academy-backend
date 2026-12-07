const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { LEARNING_BLOCKS, PERSONALIZED_HERO } = require('../actions/shared/learning-blocks')
const { COURSE_OUTLINE } = require('../actions/shared/course-outline')
const {
  getBlockRegistry, getBlockByName, getPlannerEligibleBlocks, validateBlockRegistry
} = require('../actions/eds-block-registry/registry')

const names = [
  'cards', 'columns', 'footer', 'fragment', 'header', 'hero',
  'pl-cohort-readiness', 'pl-my-priorities', 'pl-recommended', 'pl-todays-plan',
  ...LEARNING_BLOCKS, PERSONALIZED_HERO
]
const excluded = [
  'pl-todays-plan', 'pl-cohort-readiness', 'pl-my-priorities', 'pl-recommended',
  'header', 'footer', 'fragment', PERSONALIZED_HERO
]

describe('EXL EDS block registry', () => {
  it('returns the complete validated inventory in stable name order without duplicates', () => {
    const registry = getBlockRegistry()
    expect(registry.map(block => block.name)).toEqual([...names, COURSE_OUTLINE])
    expect(new Set(registry.map(block => block.name)).size).toBe(registry.length)
    expect(() => validateBlockRegistry(registry)).not.toThrow()
    expect(getBlockRegistry()).toEqual(registry)
  })

  it.each(['cards', 'columns', 'hero'])('looks up the exact registered %s descriptor', name => {
    expect(getBlockByName(name)).toEqual(getBlockRegistry().find(block => block.name === name))
  })

  it('returns undefined for unknown names without case, whitespace, class or Arco aliases', () => {
    for (const name of ['not-an-exl-block', 'Cards', ' cards', 'cards ', 'cards extra', 'card', 'product-detail']) {
      expect(getBlockByName(name)).toBeUndefined()
    }
  })

  it.each([undefined, null, 42, '', '   '])('rejects invalid lookup input %p', name => {
    expect(() => getBlockByName(name)).toThrow('non-empty string')
  })

  it('approves all eleven candidates while preserving original and implemented rendering metadata', () => {
    const eligible = getPlannerEligibleBlocks()
    expect(eligible.map(block => block.name)).toEqual(['cards', 'columns', 'hero', ...LEARNING_BLOCKS])
    for (const block of eligible) {
      expect(block.plannerEligible).toBe(true)
      expect(block.authoringContractStatus).toBe('modeled')
      expect(block.renderingReadiness).toMatchObject({
        runtimeDataContract: LEARNING_BLOCKS.includes(block.name) ? 'implemented' : 'pending',
        dataHandler: LEARNING_BLOCKS.includes(block.name) ? 'implemented' : 'pending',
        htmlRenderer: LEARNING_BLOCKS.includes(block.name) ? 'implemented' : 'pending'
      })
      expect(block.renderingReadiness.missing.length > 0).toBe(!LEARNING_BLOCKS.includes(block.name))
    }
    expect(getBlockByName('hero')).toMatchObject({
      renderingMode: 'css-driven', renderingReadiness: { frontend: 'css-only' }
    })
  })

  it.each(excluded)('keeps %s ineligible and rejects accidental enabling', name => {
    const block = getBlockByName(name)
    expect(block.plannerEligible).toBe(false)
    expect(block.eligibilityReason.trim().length).toBeGreaterThan(0)
    const registry = getBlockRegistry()
    registry.find(item => item.name === name).plannerEligible = true
    expect(() => validateBlockRegistry(registry)).toThrow('Planner eligibility is forbidden')
  })

  it('does not permit category changes to bypass protected-name exclusions', () => {
    for (const name of ['pl-recommended', 'header', 'fragment']) {
      const registry = getBlockRegistry()
      Object.assign(registry.find(item => item.name === name), { category: 'content', plannerEligible: true })
      expect(() => validateBlockRegistry(registry)).toThrow('Planner eligibility is forbidden')
    }
  })

  it('protects singleton shell ownership and current personalized instance limitations', () => {
    for (const name of ['header', 'footer', 'pl-todays-plan']) {
      const registry = getBlockRegistry()
      registry.find(item => item.name === name).repeatable = true
      expect(() => validateBlockRegistry(registry)).toThrow(/singleton|Independent personalized instances/)
    }
  })

  it('defensively copies nested descriptors returned by every accessor', () => {
    const before = getBlockRegistry()
    const full = getBlockRegistry()
    full[0].dataRequirements.push('Caller mutation')
    full[0].sourcePaths.javascript = 'Caller mutation'
    full.reverse()
    const single = getBlockByName('cards')
    single.domContract.variations.push('Caller mutation')
    single.renderingReadiness.missing.length = 0
    const eligible = getPlannerEligibleBlocks()
    eligible[0].plannerEligible = false
    eligible.pop()
    expect(getBlockRegistry()).toEqual(before)
    expect(getBlockByName('cards')).toEqual(before[0])
    expect(getPlannerEligibleBlocks()).toEqual(before.filter(block => block.plannerEligible))
  })

  it('accesses and validates metadata without filesystem or network access', () => {
    const read = jest.spyOn(fs, 'readFileSync').mockImplementation(() => { throw new Error('Unexpected file read') })
    const stat = jest.spyOn(fs, 'statSync').mockImplementation(() => { throw new Error('Unexpected filesystem access') })
    const fetch = jest.spyOn(global, 'fetch').mockImplementation(() => { throw new Error('Unexpected network request') })
    try {
      const registry = getBlockRegistry()
      validateBlockRegistry(registry)
      getBlockByName('cards')
      getPlannerEligibleBlocks()
      expect(read).not.toHaveBeenCalled()
      expect(stat).not.toHaveBeenCalled()
      expect(fetch).not.toHaveBeenCalled()
    } finally {
      read.mockRestore()
      stat.mockRestore()
      fetch.mockRestore()
    }
  })

  it.each([undefined, [], {}])('rejects invalid registry input %p', registry => {
    expect(() => validateBlockRegistry(registry)).toThrow('non-empty array')
  })

  it.each([
    'name', 'category', 'description', 'plannerEligible', 'eligibilityReason', 'repeatable',
    'renderingMode', 'dataRequirements', 'domContract', 'authoringContractStatus',
    'renderingReadiness', 'sourcePaths'
  ])('requires descriptor metadata %s', field => {
    const registry = getBlockRegistry()
    delete registry[0][field]
    expect(() => validateBlockRegistry(registry)).toThrow('descriptor fields')
  })

  it.each(['', '  ', 'Cards', 'cards extra'])('rejects malformed registry name %p', name => {
    const registry = getBlockRegistry()
    registry[0].name = name
    expect(() => validateBlockRegistry(registry)).toThrow('Invalid EDS block name')
  })

  it('rejects duplicate descriptors instead of discarding them', () => {
    const registry = getBlockRegistry()
    registry.push(structuredClone(registry[0]))
    expect(() => validateBlockRegistry(registry)).toThrow('Duplicate EDS block name')
  })

  it.each([
    ['category', 'product', /Invalid EDS category/],
    ['description', '', /description or eligibility reason/],
    ['plannerEligible', 'true', /plannerEligible must be boolean/],
    ['repeatable', 1, /repeatable must be boolean/],
    ['renderingMode', 'html-generated', /Incorrect rendering mode/],
    ['dataRequirements', [null], /Invalid dataRequirements/],
    ['domContract', {}, /Invalid existing DOM contract/],
    ['authoringContractStatus', 'runtime-schema', /Incorrect authoring contract status/],
    ['renderingReadiness', null, /Invalid rendering readiness/],
    ['sourcePaths', {}, /Invalid source path roles/]
  ])('rejects invalid descriptor %s', (field, value, message) => {
    const registry = getBlockRegistry()
    registry[0][field] = value
    expect(() => validateBlockRegistry(registry)).toThrow(message)
  })

  it('requires meaningful ineligibility reasons', () => {
    const registry = getBlockRegistry()
    registry.find(block => block.name === 'footer').eligibilityReason = '   '
    expect(() => validateBlockRegistry(registry)).toThrow('description or eligibility reason')
  })

  it('rejects unsupported readiness claims and missing pending implementation details', () => {
    const implemented = getBlockRegistry()
    implemented[0].renderingReadiness.htmlRenderer = 'implemented'
    expect(() => validateBlockRegistry(implemented)).toThrow('is not implemented')
    const wrongFrontend = getBlockRegistry()
    wrongFrontend[0].renderingReadiness.frontend = 'css-only'
    expect(() => validateBlockRegistry(wrongFrontend)).toThrow('Incorrect frontend readiness')
    const missing = getBlockRegistry()
    missing[0].renderingReadiness.missing = []
    expect(() => validateBlockRegistry(missing)).toThrow('Missing pending implementation details')
  })

  it.each([
    ['directory', '../arco/blocks/cards'],
    ['javascript', '../exl-academy/blocks/cards/other.js'],
    ['css', 'https://example.test/cards.css'],
    ['authoringDefinition', null]
  ])('rejects incorrect or foreign source path %s', (field, value) => {
    const registry = getBlockRegistry()
    registry[0].sourcePaths[field] = value
    expect(() => validateBlockRegistry(registry)).toThrow(/Invalid .*source/)
  })
})

const frontendRoot = path.resolve(__dirname, '../../exl-academy')
let frontendPresent = true
try {
  assert.ok(fs.statSync(frontendRoot).isDirectory(), 'Frontend checkout must be a directory')
} catch (error) {
  if (error.code !== 'ENOENT') throw error
  frontendPresent = false
  console.warn('[eds-block-registry] Frontend checkout is absent; only source-existence checks are skipped.')
}
const describeSources = frontendPresent ? describe : describe.skip

describeSources('verified frontend source paths', () => {
  it.each(names)('verifies all registered implementation and authoring sources for %s', name => {
    const block = getBlockByName(name)
    for (const [role, source] of Object.entries(block.sourcePaths)) {
      if (source === null) continue
      const stats = fs.statSync(path.resolve(__dirname, '..', source))
      expect(role === 'directory' ? stats.isDirectory() : stats.isFile()).toBe(true)
    }
  })

  it.each(names.filter(name => !['header', 'footer', PERSONALIZED_HERO].includes(name)))('checks the existing authoring status for %s', name => {
    const block = getBlockByName(name)
    const authoring = JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', block.sourcePaths.authoringDefinition), 'utf8'))
    expect(authoring.definitions.some(definition => definition.id === name)).toBe(true)
    expect(Array.isArray(authoring.models)).toBe(true)
    expect(authoring.models.length > 0).toBe(block.authoringContractStatus === 'modeled')
  })

  it('keeps the dedicated mandatory Hero backend-owned rather than exposing an author-selectable model', () => {
    const block = getBlockByName(PERSONALIZED_HERO)
    expect(block.authoringContractStatus).toBe('backend-owned')
    expect(block.sourcePaths.authoringDefinition).toBeNull()
    expect(fs.existsSync(path.join(frontendRoot, 'blocks', PERSONALIZED_HERO, `_${PERSONALIZED_HERO}.json`))).toBe(false)
  })

  it.each(['header', 'footer'])('verifies %s has no local authoring definition', name => {
    expect(getBlockByName(name).sourcePaths.authoringDefinition).toBeNull()
    expect(fs.existsSync(path.join(frontendRoot, 'blocks', name, `_${name}.json`))).toBe(false)
  })

  it('verifies Hero has an empty JavaScript file and CSS-driven rendering', () => {
    const block = getBlockByName('hero')
    expect(fs.statSync(path.resolve(__dirname, '..', block.sourcePaths.javascript)).size).toBe(0)
    expect(block.renderingMode).toBe('css-driven')
  })
})
