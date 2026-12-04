const registry = require('../actions/eds-block-registry/registry')
const {
  validateBlockPlan, EdsPlanValidationError, MAX_BLOCK_INSTANCES
} = require('../actions/eds-block-planner/validation')

const textFor = blocks => JSON.stringify({ schemaVersion: 1, blocks })

afterEach(() => jest.restoreAllMocks())

describe('strict EDS block plan validation', () => {
  it('preserves exact order, permits a subset without Hero and returns only the contract', () => {
    expect(validateBlockPlan(textFor(['columns', 'cards']))).toEqual({ schemaVersion: 1, blocks: ['columns', 'cards'] })
    expect(validateBlockPlan(textFor(['cards']))).toEqual({ schemaVersion: 1, blocks: ['cards'] })
  })

  it('uses registry repeatability and accepts the configured six-instance boundary', () => {
    const names = Array(MAX_BLOCK_INSTANCES).fill('cards')
    expect(validateBlockPlan(textFor(names))).toEqual({ schemaVersion: 1, blocks: names })
    expect(MAX_BLOCK_INSTANCES).toBe(6)
  })

  it('rejects repeated names when a registered eligible descriptor is non-repeatable', () => {
    const lookup = registry.getBlockByName
    jest.spyOn(registry, 'getBlockByName').mockImplementation(name => {
      const block = lookup(name)
      return block ? { ...block, repeatable: false } : undefined
    })
    expect(() => validateBlockPlan(textFor(['cards', 'cards']))).toThrow('not repeatable')
  })

  it('rejects one instance beyond the page limit', () => {
    expect(() => validateBlockPlan(textFor(Array(MAX_BLOCK_INSTANCES + 1).fill('cards')))).toThrow('1 to 6 instances')
  })

  it.each(['unknown-block', 'Cards', ' cards', 'cards ', 'cards extra', 'course:17048545'])('rejects unknown or non-exact name %s', name => {
    expect(() => validateBlockPlan(textFor([name]))).toThrow('exact registered name')
  })

  it.each([
    'header', 'footer', 'fragment', 'pl-todays-plan',
    'pl-my-priorities', 'pl-cohort-readiness', 'pl-recommended'
  ])('rejects registered ineligible %s', name => {
    expect(() => validateBlockPlan(textFor([name]))).toThrow('not planner-eligible')
  })

  it('checks the current eligible registry subset, not a hardcoded second list', () => {
    jest.spyOn(registry, 'getPlannerEligibleBlocks').mockReturnValue([registry.getBlockByName('columns')])
    expect(validateBlockPlan(textFor(['columns']))).toEqual({ schemaVersion: 1, blocks: ['columns'] })
    expect(() => validateBlockPlan(textFor(['cards']))).toThrow('not planner-eligible')
  })

  it('accepts approved new names but rejects names outside the current learner allowlist', () => {
    const blocks = ['skills-development', 'continue-learning', 'hero']
    expect(validateBlockPlan(textFor(blocks), blocks)).toEqual({ schemaVersion: 1, blocks })
    expect(() => validateBlockPlan(textFor(['achievements']), blocks)).toThrow('not currently available')
    expect(() => validateBlockPlan(textFor(['recommended-learning']), blocks)).toThrow('not currently available')
    expect(() => validateBlockPlan(textFor(['header']), blocks)).toThrow('not planner-eligible')
  })

  it.each([[], ['hero', 'hero'], ['header'], new Array(1), 'hero'])('rejects invalid current availability %p', names => {
    expect(() => validateBlockPlan(textFor(['hero']), names)).toThrow('Current availability')
  })

  it.each([undefined, null, '', '  ', {}, 42])('rejects missing or non-text response %p', text => {
    expect(() => validateBlockPlan(text)).toThrow(EdsPlanValidationError)
  })

  it.each(['{', '```json\n{"schemaVersion":1,"blocks":["cards"]}\n```'])('rejects malformed JSON %s', text => {
    expect(() => validateBlockPlan(text)).toThrow('valid JSON')
  })

  it.each(['null', '[]', '1', '"cards"'])('rejects non-object JSON %s', text => {
    expect(() => validateBlockPlan(text)).toThrow('JSON object')
  })

  it.each([
    { schemaVersion: 2, blocks: ['cards'] },
    { schemaVersion: '1', blocks: ['cards'] },
    { schemaVersion: 1 },
    { blocks: ['cards'] },
    { schemaVersion: 1, blocks: 'cards' },
    { schemaVersion: 1, blocks: [] },
    { schemaVersion: 1, blocks: [null] },
    { schemaVersion: 1, blocks: [42] },
    { schemaVersion: 1, blocks: [{ block: 'cards', instanceId: 'section-01' }] },
    { schemaVersion: 1, blocks: ['cards'], html: '<div></div>' },
    { schemaVersion: 1, blocks: ['cards'], courseIds: ['course:17048545'] }
  ])('rejects schema violations %j', plan => {
    expect(() => validateBlockPlan(JSON.stringify(plan))).toThrow(EdsPlanValidationError)
  })

  it('bounds response text and does not echo raw untrusted output in errors', () => {
    expect(() => validateBlockPlan(' '.repeat(4096) + '{}')).toThrow('4096 characters')
    let validationError
    try {
      validateBlockPlan(textFor(['private-token-should-not-escape']))
    } catch (error) {
      validationError = error
    }
    expect(validationError).toBeInstanceOf(EdsPlanValidationError)
    expect(validationError.message).not.toContain('private-token')
    expect(validationError.code).toBe('EDS_PLAN_INVALID')
  })

  it('is deterministic without changing the registry or sharing returned arrays', () => {
    const before = registry.getBlockRegistry()
    const text = textFor(['hero', 'cards'])
    const first = validateBlockPlan(text)
    const second = validateBlockPlan(text)
    expect(second).toEqual(first)
    first.blocks.reverse()
    expect(second.blocks).toEqual(['hero', 'cards'])
    expect(registry.getBlockRegistry()).toEqual(before)
  })
})
