/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const assert = require('node:assert/strict')
const { LEARNING_BLOCKS } = require('../shared/learning-blocks')
const { LEARNING_DESCRIPTORS, HERO_DESCRIPTOR, OUTLINE_DESCRIPTOR, COHORT_DESCRIPTOR, COLLECTION_DESCRIPTORS } = require('./learning-blocks')
const { DEFAULT_BLOCKS } = require('../shared/default-blocks')
const { COURSE_OUTLINE } = require('../shared/course-outline')

const CATEGORIES = new Set(['content', 'layout', 'personalized', 'shell'])
const EXCLUDED_NAMES = new Set([
  'header', 'footer', 'fragment', 'pl-todays-plan',
  'pl-cohort-readiness', 'pl-my-priorities', 'pl-recommended', COURSE_OUTLINE
])
const DESCRIPTOR_FIELDS = [
  'name', 'category', 'description', 'plannerEligible', 'eligibilityReason', 'repeatable',
  'renderingMode', 'dataRequirements', 'domContract', 'authoringContractStatus',
  'renderingReadiness', 'sourcePaths'
]
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const hasText = value => typeof value === 'string' && value.trim().length > 0
const isTextArray = value => Array.isArray(value) && value.every(hasText)

const BLOCK_REGISTRY = [
  {
    name: 'cards',
    category: 'content',
    description: 'Transforms authored card rows into a styled list with optional images and rich text.',
    plannerEligible: true,
    eligibilityReason: 'The block-scoped decorator and card authoring model are understood; backend population and rendering are still pending.',
    repeatable: true,
    renderingMode: 'existing-decorator',
    dataRequirements: [
      'Authored card rows; the authoring item model supplies image and text fields without required flags.',
      'Image content, when present, uses picture > img; rich text and images are optional in the decorator.'
    ],
    domContract: {
      rows: 'Each direct block child becomes one list item; an empty block becomes an empty list.',
      cells: 'Row element children become cells. A cell with exactly one element child and a descendant picture is classified as an image cell; other cells are card bodies.',
      behavior: 'Produces ul/li, cards-card-image and cards-card-body; optimizes supplied pictures. No learner status is inferred.',
      variations: []
    },
    authoringContractStatus: 'modeled',
    renderingReadiness: {
      frontend: 'decorator-available',
      runtimeDataContract: 'pending',
      dataHandler: 'pending',
      htmlRenderer: 'pending',
      missing: ['Validated mock composition data contract and selection handler.', 'Block-specific backend EDS HTML renderer.']
    },
    sourcePaths: {
      directory: '../exl-academy/blocks/cards',
      javascript: '../exl-academy/blocks/cards/cards.js',
      css: '../exl-academy/blocks/cards/cards.css',
      authoringDefinition: '../exl-academy/blocks/cards/_cards.json'
    }
  },
  {
    name: 'columns',
    category: 'layout',
    description: 'Arranges authored row cells into responsive columns, with optional image columns.',
    plannerEligible: true,
    eligibilityReason: 'The first-row cell-count rule and columns authoring model are understood; backend population and rendering are still pending.',
    repeatable: true,
    renderingMode: 'existing-decorator',
    dataRequirements: [
      'At least one authored row, because the decorator dereferences the first row.',
      'Element cells in each row; the first row determines the column-count class.',
      'The authoring template defaults to two columns and one row; its model exposes columns and rows, not a backend content schema.'
    ],
    domContract: {
      rows: 'At least one row is required; authored rows are retained.',
      cells: 'The first row element-cell count produces columns-N-cols. The decorator does not enforce fixed or uniform row arity.',
      behavior: 'The nearest div wrapper of a picture receives columns-img-col when it has exactly one element child. CSS stacks cells on mobile and uses a row layout from 900px.',
      variations: []
    },
    authoringContractStatus: 'modeled',
    renderingReadiness: {
      frontend: 'decorator-available',
      runtimeDataContract: 'pending',
      dataHandler: 'pending',
      htmlRenderer: 'pending',
      missing: ['Validated mock row/cell content contract and data handler.', 'Block-specific backend EDS HTML renderer.']
    },
    sourcePaths: {
      directory: '../exl-academy/blocks/columns',
      javascript: '../exl-academy/blocks/columns/columns.js',
      css: '../exl-academy/blocks/columns/columns.css',
      authoringDefinition: '../exl-academy/blocks/columns/_columns.json'
    }
  },
  {
    name: 'footer',
    category: 'shell',
    description: 'Delegates the global footer to the remote EXL footer module.',
    plannerEligible: false,
    eligibilityReason: 'Owned by the global page loader; personalized planning must not select, reorder, duplicate or remove the footer.',
    repeatable: false,
    renderingMode: 'specialized-loading',
    dataRequirements: ['Global footer container, configured EXL module origin and page language; no mock learner block data.'],
    domContract: {
      rows: 'No local authored row contract; the page loader constructs the footer block.',
      cells: 'No local cell parser; the block is delegated to the remote EXL module.',
      behavior: 'Remote markup and internal data contracts are unknown from local sources. Local CSS is an override placeholder.',
      variations: []
    },
    authoringContractStatus: 'global-shell',
    renderingReadiness: {
      frontend: 'specialized-loader',
      runtimeDataContract: 'out-of-scope',
      dataHandler: 'out-of-scope',
      htmlRenderer: 'out-of-scope',
      missing: ['Remote footer internals are not established by the local repository.']
    },
    sourcePaths: {
      directory: '../exl-academy/blocks/footer',
      javascript: '../exl-academy/blocks/footer/footer.js',
      css: '../exl-academy/blocks/footer/footer.css',
      authoringDefinition: null
    }
  },
  {
    name: 'fragment',
    category: 'content',
    description: 'Loads a referenced same-origin fragment and recursively decorates its sections.',
    plannerEligible: false,
    eligibilityReason: 'Specialized client-side fragment fetching and recursive loading are not an approved ordinary backend-populated composition contract.',
    repeatable: true,
    renderingMode: 'specialized-loading',
    dataRequirements: [
      'The first anchor href, or otherwise trimmed block text, supplies a root-relative reference that must not start with //.',
      'Retrievable .plain.html fragment content; the authoring model has a reference field.'
    ],
    domContract: {
      rows: 'No fixed row count; the reference is found anywhere in the block.',
      cells: 'No cell-count parser; anchor href takes precedence over block text.',
      behavior: 'Fetches the referenced fragment, decorates its main and loads sections, then replaces block content on success. Loading is block-scoped.',
      variations: []
    },
    authoringContractStatus: 'modeled',
    renderingReadiness: {
      frontend: 'specialized-loader',
      runtimeDataContract: 'out-of-scope',
      dataHandler: 'out-of-scope',
      htmlRenderer: 'out-of-scope',
      missing: ['Approved fragment inventory and composition rules for referenced content.']
    },
    sourcePaths: {
      directory: '../exl-academy/blocks/fragment',
      javascript: '../exl-academy/blocks/fragment/fragment.js',
      css: '../exl-academy/blocks/fragment/fragment.css',
      authoringDefinition: '../exl-academy/blocks/fragment/_fragment.json'
    }
  },
  {
    name: 'header',
    category: 'shell',
    description: 'Delegates the global header to the remote EXL header module.',
    plannerEligible: false,
    eligibilityReason: 'Owned by the global page loader; personalized planning must not select, reorder, duplicate or remove the header.',
    repeatable: false,
    renderingMode: 'specialized-loading',
    dataRequirements: ['Global header container, configured EXL origin, page language and existing session callbacks; no mock learner block data.'],
    domContract: {
      rows: 'No local authored row contract; the page loader constructs the header block.',
      cells: 'No local cell parser; the block is delegated to the remote EXL module.',
      behavior: 'Remote markup and internal data contracts are unknown from local sources. Local CSS overrides are attached to the header shadow root.',
      variations: []
    },
    authoringContractStatus: 'global-shell',
    renderingReadiness: {
      frontend: 'specialized-loader',
      runtimeDataContract: 'out-of-scope',
      dataHandler: 'out-of-scope',
      htmlRenderer: 'out-of-scope',
      missing: ['Remote header internals are not established by the local repository.']
    },
    sourcePaths: {
      directory: '../exl-academy/blocks/header',
      javascript: '../exl-academy/blocks/header/header.js',
      css: '../exl-academy/blocks/header/header.css',
      authoringDefinition: null
    }
  },
  {
    name: 'hero',
    category: 'content',
    description: 'Styles authored hero content using CSS; its JavaScript file has no decorator.',
    plannerEligible: true,
    eligibilityReason: 'The image/imageAlt/text authoring model and CSS-driven behavior are understood; backend population and rendering are still pending.',
    repeatable: true,
    renderingMode: 'css-driven',
    dataRequirements: [
      'The authoring model provides image, imageAlt and rich-text text fields without required flags.',
      'Supplied headings and pictures are styled by hero CSS; image selection and heading/background contrast are not inferred.'
    ],
    domContract: {
      rows: 'No JavaScript row parser or enforced row count; authored content remains unchanged.',
      cells: 'No JavaScript cell parser or enforced cell count.',
      behavior: 'The JavaScript module is empty. CSS styles descendant h1, picture and img, including an absolute background picture and responsive padding.',
      variations: []
    },
    authoringContractStatus: 'modeled',
    renderingReadiness: {
      frontend: 'css-only',
      runtimeDataContract: 'pending',
      dataHandler: 'pending',
      htmlRenderer: 'pending',
      missing: ['Validated mock hero content contract and explicit visual/heading requirements.', 'Block-specific backend EDS HTML renderer.']
    },
    sourcePaths: {
      directory: '../exl-academy/blocks/hero',
      javascript: '../exl-academy/blocks/hero/hero.js',
      css: '../exl-academy/blocks/hero/hero.css',
      authoringDefinition: '../exl-academy/blocks/hero/_hero.json'
    }
  },
  {
    name: 'pl-cohort-readiness',
    category: 'personalized',
    description: 'Shows readiness for the nearest upcoming enrolled learning program using ALM-shaped data.',
    plannerEligible: false,
    eligibilityReason: 'The decorator discards authored content and depends on disabled ALM-related helpers; no new mock rendering contract exists.',
    repeatable: false,
    renderingMode: 'existing-decorator',
    dataRequirements: [
      'Learning-object-root JSON:API data with enrollment and instance relationships; an enrolled learningProgram with a future instance dateStart.',
      'Optional subLOs and included sub-course enrollment states provide checklist names and completion.',
      'Shared block-ID decisions and optional reason/emphasis; independent mock instance data is not supported.'
    ],
    domContract: {
      rows: 'An empty block root is accepted; authored rows are discarded.',
      cells: 'Authored cells are discarded, not parsed as populated block data.',
      behavior: 'Builds a skeleton and, with provider data, a title/readiness/checklist. False decisions or unavailable content hide the block; the current ALM helper rejects.',
      variations: ['Existing hub data-emphasis=true presentation.']
    },
    authoringContractStatus: 'registration-only',
    renderingReadiness: {
      frontend: 'content-disabled',
      runtimeDataContract: 'pending',
      dataHandler: 'pending',
      htmlRenderer: 'pending',
      missing: ['Explicit mock cohort schedule/prerequisite facts and runtime rendering contract.', 'Mock-fed frontend consumption and block-specific data/HTML implementation.']
    },
    sourcePaths: {
      directory: '../exl-academy/blocks/pl-cohort-readiness',
      javascript: '../exl-academy/blocks/pl-cohort-readiness/pl-cohort-readiness.js',
      css: '../exl-academy/blocks/pl-cohort-readiness/pl-cohort-readiness.css',
      authoringDefinition: '../exl-academy/blocks/pl-cohort-readiness/_pl-cohort-readiness.json'
    }
  },
  {
    name: 'pl-my-priorities',
    category: 'personalized',
    description: 'Groups ALM-shaped learning objects into the current browser-side priority buckets.',
    plannerEligible: false,
    eligibilityReason: 'The decorator discards authored content and depends on disabled ALM-related helpers; no new mock rendering contract exists.',
    repeatable: false,
    renderingMode: 'existing-decorator',
    dataRequirements: [
      'Learning-object-root JSON:API records and included enrollment resources, with IDs, titles, type, state and progressPercent.',
      'Enrollment presence and optional dueDate feed Now, Next, This week and Upcoming buckets.',
      'Shared block-ID decisions and optional reason/emphasis; independent mock instance data is not supported.'
    ],
    domContract: {
      rows: 'An empty block root is accepted; authored rows are discarded.',
      cells: 'Authored cells are discarded, not parsed as populated block data.',
      behavior: 'Builds a skeleton and provider-derived group lists, omitting empty groups. False decisions or unavailable content hide the block; the current ALM helper rejects.',
      variations: ['Existing hub data-emphasis=true presentation.']
    },
    authoringContractStatus: 'registration-only',
    renderingReadiness: {
      frontend: 'content-disabled',
      runtimeDataContract: 'pending',
      dataHandler: 'pending',
      htmlRenderer: 'pending',
      missing: ['Dedicated mock runtime contract and approved backend-owned priority grouping.', 'Mock-fed frontend consumption and block-specific data/HTML implementation.']
    },
    sourcePaths: {
      directory: '../exl-academy/blocks/pl-my-priorities',
      javascript: '../exl-academy/blocks/pl-my-priorities/pl-my-priorities.js',
      css: '../exl-academy/blocks/pl-my-priorities/pl-my-priorities.css',
      authoringDefinition: '../exl-academy/blocks/pl-my-priorities/_pl-my-priorities.json'
    }
  },
  {
    name: 'pl-recommended',
    category: 'personalized',
    description: 'Displays up to five ALM-shaped recommendation records.',
    plannerEligible: false,
    eligibilityReason: 'The decorator discards authored content and depends on disabled ALM-related helpers; no new mock rendering contract exists.',
    repeatable: false,
    renderingMode: 'existing-decorator',
    dataRequirements: [
      'Learning-object-root JSON:API recommendation records with IDs and titles; type and duration are optional display metadata.',
      'Current data access uses the disabled /recommendations helper; catalog presence does not establish recommendation or enrollment.',
      'Shared block-ID decisions and optional reason/emphasis; independent mock instance data is not supported.'
    ],
    domContract: {
      rows: 'An empty block root is accepted; authored rows are discarded.',
      cells: 'Authored cells are discarded, not parsed as populated block data.',
      behavior: 'Builds a skeleton and, with provider data, a heading and card list. False decisions or unavailable content hide the block; the current ALM helper rejects.',
      variations: ['Existing hub data-emphasis=true presentation.']
    },
    authoringContractStatus: 'registration-only',
    renderingReadiness: {
      frontend: 'content-disabled',
      runtimeDataContract: 'pending',
      dataHandler: 'pending',
      htmlRenderer: 'pending',
      missing: ['Dedicated mock recommendation/runtime rendering contract.', 'Mock-fed frontend consumption and block-specific data/HTML implementation.']
    },
    sourcePaths: {
      directory: '../exl-academy/blocks/pl-recommended',
      javascript: '../exl-academy/blocks/pl-recommended/pl-recommended.js',
      css: '../exl-academy/blocks/pl-recommended/pl-recommended.css',
      authoringDefinition: '../exl-academy/blocks/pl-recommended/_pl-recommended.json'
    }
  },
  {
    name: 'pl-todays-plan',
    category: 'personalized',
    description: 'Shows up to three partial STARTED learning objects using ALM-shaped enrollment data.',
    plannerEligible: false,
    eligibilityReason: 'The decorator discards authored content and depends on disabled ALM-related helpers; no new mock rendering contract exists.',
    repeatable: false,
    renderingMode: 'existing-decorator',
    dataRequirements: [
      'Learning-object-root JSON:API data and included enrollment resources joined through relationship IDs.',
      'IDs/titles and STARTED enrollment state with numeric progressPercent strictly between 0 and 100; highest progress first.',
      'Shared block-ID decisions and optional reason/emphasis; learning links are currently placeholders and independent mock instance data is not supported.'
    ],
    domContract: {
      rows: 'An empty block root is accepted; authored rows are discarded.',
      cells: 'Authored cells are discarded, not parsed as populated block data.',
      behavior: 'Builds a skeleton and provider-derived title/progress/Continue lists. False decisions or unavailable content hide the block; the current ALM helper rejects.',
      variations: ['Existing hub data-emphasis=true presentation.']
    },
    authoringContractStatus: 'registration-only',
    renderingReadiness: {
      frontend: 'content-disabled',
      runtimeDataContract: 'pending',
      dataHandler: 'pending',
      htmlRenderer: 'pending',
      missing: ['Dedicated mock continuation/runtime rendering contract.', 'Mock-fed frontend consumption and block-specific data/HTML implementation.']
    },
    sourcePaths: {
      directory: '../exl-academy/blocks/pl-todays-plan',
      javascript: '../exl-academy/blocks/pl-todays-plan/pl-todays-plan.js',
      css: '../exl-academy/blocks/pl-todays-plan/pl-todays-plan.css',
      authoringDefinition: '../exl-academy/blocks/pl-todays-plan/_pl-todays-plan.json'
    }
  }
].concat(LEARNING_DESCRIPTORS, HERO_DESCRIPTOR, OUTLINE_DESCRIPTOR, COHORT_DESCRIPTOR, COLLECTION_DESCRIPTORS)

/** Pure descriptor/policy validation; actual source existence is checked by source tests. */
function validateBlockRegistry (registry) {
  assert.ok(Array.isArray(registry) && registry.length > 0, 'EDS block registry must be a non-empty array')
  const names = new Set()
  for (const block of registry) {
    assert.ok(isRecord(block), 'EDS block descriptor must be an object')
    assert.deepEqual(Object.keys(block).sort(), [...DESCRIPTOR_FIELDS].sort(), 'Invalid EDS descriptor fields')
    assert.ok(hasText(block.name) && /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(block.name), 'Invalid EDS block name')
    assert.ok(!names.has(block.name), `Duplicate EDS block name: ${block.name}`)
    names.add(block.name)
    assert.ok(CATEGORIES.has(block.category), `Invalid EDS category for ${block.name}`)
    assert.ok(hasText(block.description) && hasText(block.eligibilityReason), `Missing description or eligibility reason for ${block.name}`)
    assert.equal(typeof block.plannerEligible, 'boolean', `plannerEligible must be boolean for ${block.name}`)
    assert.equal(typeof block.repeatable, 'boolean', `repeatable must be boolean for ${block.name}`)
    assert.ok(isTextArray(block.dataRequirements), `Invalid dataRequirements for ${block.name}`)
    assert.ok(isRecord(block.domContract) && ['rows', 'cells', 'behavior'].every(key => hasText(block.domContract[key])) &&
      isTextArray(block.domContract.variations), `Invalid existing DOM contract for ${block.name}`)
    assert.ok(isRecord(block.renderingReadiness) && isTextArray(block.renderingReadiness.missing),
      `Invalid rendering readiness for ${block.name}`)

    const implementedLearning = LEARNING_BLOCKS.includes(block.name)
    const mandatoryHero = DEFAULT_BLOCKS.includes(block.name)
    const outline = block.name === COURSE_OUTLINE
    const personalized = block.category === 'personalized' || block.name.startsWith('pl-')
    const legacyPersonalized = block.name.startsWith('pl-')
    const shell = block.category === 'shell' || ['header', 'footer'].includes(block.name)
    const fragment = block.name === 'fragment'
    if ((personalized && !implementedLearning) || shell || EXCLUDED_NAMES.has(block.name)) {
      assert.equal(block.plannerEligible, false, `Planner eligibility is forbidden for ${block.name} under the composition policy`)
    }
    if (implementedLearning) assert.equal(block.category, 'personalized', `Incorrect learning category for ${block.name}`)
    if (personalized) {
      assert.equal(block.category, 'personalized', `Incorrect personalized category for ${block.name}`)
      assert.equal(block.repeatable, implementedLearning, `Independent personalized instances are not supported for ${block.name}`)
    }
    if (shell) {
      assert.equal(block.category, 'shell', `Incorrect shell category for ${block.name}`)
      assert.equal(block.repeatable, false, `Shell block ${block.name} must remain a singleton`)
    }
    if (['cards', 'hero', 'fragment'].includes(block.name)) assert.equal(block.category, 'content', `Incorrect content category for ${block.name}`)
    if (block.name === 'columns') assert.equal(block.category, 'layout', 'columns must use the layout category')

    const specialized = shell || fragment
    const expectedMode = outline ? 'backend-only' : specialized ? 'specialized-loading' : block.name === 'hero' ? 'css-driven' : 'existing-decorator'
    const expectedFrontend = outline ? 'not-implemented' : specialized ? 'specialized-loader' : legacyPersonalized ? 'content-disabled'
      : block.name === 'hero' ? 'css-only' : 'decorator-available'
    const expectedAuthoring = mandatoryHero || outline ? 'backend-owned' : shell ? 'global-shell' : legacyPersonalized ? 'registration-only' : 'modeled'
    assert.equal(block.renderingMode, expectedMode, `Incorrect rendering mode for ${block.name}`)
    assert.equal(block.renderingReadiness.frontend, expectedFrontend, `Incorrect frontend readiness for ${block.name}`)
    assert.equal(block.authoringContractStatus, expectedAuthoring, `Incorrect authoring contract status for ${block.name}`)
    for (const key of ['runtimeDataContract', 'dataHandler', 'htmlRenderer']) {
      assert.equal(block.renderingReadiness[key], specialized ? 'out-of-scope' : implementedLearning || mandatoryHero || outline ? 'implemented' : 'pending',
        `Backend ${key} is not implemented for ${block.name}`)
    }
    if (outline || (!specialized && !implementedLearning && !mandatoryHero)) assert.ok(block.renderingReadiness.missing.length > 0, `Missing pending implementation details for ${block.name}`)

    const prefix = `../exl-academy/blocks/${block.name}`
    assert.ok(isRecord(block.sourcePaths), `Invalid source paths for ${block.name}`)
    assert.deepEqual(Object.keys(block.sourcePaths).sort(), ['authoringDefinition', 'css', 'directory', 'javascript'],
      `Invalid source path roles for ${block.name}`)
    assert.equal(block.sourcePaths.directory, outline ? null : prefix, `Invalid source directory for ${block.name}`)
    assert.equal(block.sourcePaths.javascript, outline ? null : `${prefix}/${block.name}.js`, `Invalid JavaScript source path for ${block.name}`)
    assert.equal(block.sourcePaths.css, outline ? null : `${prefix}/${block.name}.css`, `Invalid CSS source path for ${block.name}`)
    assert.equal(block.sourcePaths.authoringDefinition, shell || mandatoryHero || outline ? null : `${prefix}/_${block.name}.json`,
      `Invalid authoring source path for ${block.name}`)
  }
}

validateBlockRegistry(BLOCK_REGISTRY)

/** Returns the full inventory in stable order as a defensive deep copy. */
function getBlockRegistry () {
  return structuredClone(BLOCK_REGISTRY)
}

/** Exact lookup; unknown strings return undefined, invalid argument types/empty strings throw. */
function getBlockByName (name) {
  assert.ok(hasText(name), 'Block lookup name must be a non-empty string')
  const block = BLOCK_REGISTRY.find(item => item.name === name)
  return block === undefined ? undefined : structuredClone(block)
}

/** Static approval is independent of per-learner data availability and rendering readiness. */
function getPlannerEligibleBlocks () {
  return structuredClone(BLOCK_REGISTRY.filter(block => block.plannerEligible))
}

/** Original three implemented stages retain historical metadata; new readiness is independent of selection. */
function getRenderableBlocks () {
  return structuredClone(BLOCK_REGISTRY.filter(block => ['cards', 'columns', 'hero'].includes(block.name) ||
    ['runtimeDataContract', 'dataHandler', 'htmlRenderer'].every(key => block.renderingReadiness[key] === 'implemented')))
}

module.exports = { getBlockRegistry, getBlockByName, getPlannerEligibleBlocks, getRenderableBlocks, validateBlockRegistry }
