/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const { LEARNING_BLOCKS, HEADINGS, PERSONALIZED_HERO } = require('../shared/learning-blocks')
const { COURSE_OUTLINE } = require('../shared/course-outline')
const { SUGGESTED_COHORTS } = require('../shared/default-blocks')
const { COLLECTION_BLOCKS, RECOMMENDED_LEARNINGS } = require('../shared/learning-collections')

const REQUIREMENTS = {
  'learning-spotlight': 'An explicit approved feature selection and exact course/program catalog reference; no implicit selection source.',
  'learning-stats': 'Existing summary and Phase 15 statistics; unavailable active-program/time/assessment values stay null.',
  'continue-learning': 'Selected learner course enrollments in STARTED state with exact progress strictly between 0 and 100.',
  'recommended-learning': 'Explicit approved recommendation references/reasons; catalog presence is not a recommendation.',
  'learning-path': 'Explicit program enrollment, ordered catalog membership and validated Phase 15 member/program progress.',
  'skills-development': 'Selected skill/evidence records and existing latest assessment-backed practice; no inferred proficiency.',
  'explore-categories': 'The seven approved category assignments and actual course counts; original unclassified records stay unclassified.',
  achievements: 'Explicit selected synthetic awards, completed learning evidence and optional linked internal completion record.'
}

const DESCRIPTIONS = {
  'learning-spotlight': 'A single explicitly selected learning item; never infer which course is featured.',
  'learning-stats': 'Selected learner enrollment/completion metrics and recorded statistics; unknown metrics remain null.',
  'continue-learning': 'Current STARTED course enrollments and exact progress, excluding completed and not-started learning.',
  'recommended-learning': 'Explicit approved recommendations only; never select courses or invent recommendations.',
  'learning-path': 'A valid enrolled program, its explicit ordered course sequence and existing progress.',
  'skills-development': 'Distinct declarations, interests, learning targets and supported practice assessment evidence.',
  'explore-categories': 'The approved seven-category taxonomy with actual catalog course counts.',
  achievements: 'Explicit synthetic awards supported by completion evidence, not inferred qualifications.'
}

const LEARNING_DESCRIPTORS = LEARNING_BLOCKS.map(name => ({
  name,
  category: 'personalized',
  description: `${HEADINGS[name]}: ${DESCRIPTIONS[name]}`,
  plannerEligible: true,
  eligibilityReason: 'Phase 18 approves static planning; each request must independently establish valid data and source availability.',
  repeatable: true,
  renderingMode: 'existing-decorator',
  dataRequirements: [REQUIREMENTS[name], 'Approved media and internal actions are optional supplied inputs, never invented.'],
  domContract: {
    rows: 'One introductory H2 row/cell, followed by ordered direct DIV item rows.',
    cells: name === 'learning-stats' ? 'Four cells: metric identity, label, nullable numeric value, supporting text.'
      : `Four cells: H3/description content, exact named P/STRONG facts, ${name === 'learning-path' ? 'prerequisite rich text' : name === 'skills-development' ? 'related-learning rich text' : 'optional approved image'}, supplied actions.`,
    behavior: 'The existing local decorator enhances supplied values exactly once; backend data remains source-bound.',
    variations: [],
    emptyBehavior: 'Known empty data is omitted with its original index and reason; no filler item is rendered.',
    blockedBehavior: 'Unavailable selection/evidence/relationships produce an explicit blocked omission, not fabricated content.'
  },
  authoringContractStatus: 'modeled',
  renderingReadiness: {
    frontend: 'decorator-available',
    runtimeDataContract: 'implemented',
    dataHandler: 'implemented',
    htmlRenderer: 'implemented',
    implementationPaths: {
      dataHandler: 'actions/eds-block-orchestrator/learning-handlers.js',
      jsonPopulator: 'actions/eds-block-populator/learning-populators.js',
      htmlRenderer: 'actions/eds-html-renderer/learning-renderers.js'
    },
    missing: []
  },
  sourcePaths: {
    directory: `../exl-academy/blocks/${name}`,
    javascript: `../exl-academy/blocks/${name}/${name}.js`,
    css: `../exl-academy/blocks/${name}/${name}.css`,
    authoringDefinition: `../exl-academy/blocks/${name}/_${name}.json`
  }
}))

const HERO_DESCRIPTOR = {
  name: PERSONALIZED_HERO,
  category: 'personalized',
  description: 'Mandatory backend-owned welcome and deterministic source-bound learning cards; never selected by a planner.',
  plannerEligible: false,
  eligibilityReason: 'The synthetic page owner supplies exactly one first instance outside optional Gemini planning.',
  repeatable: false,
  renderingMode: 'existing-decorator',
  dataRequirements: [
    'Validated selected synthetic profile, explicit started courses, validated open-program summaries or explicit award fallback.',
    'No invented media, navigation, progress, source selection or qualifications.'
  ],
  domContract: {
    rows: 'One dedicated H1 intro with schema/status facts, followed by ordered source-bound item rows; zero items is valid.',
    cells: 'Two intro cells; four item cells: H3/description, named facts, optional approved image, supplied actions.',
    behavior: 'Backend-owned order; local manual accessible carousel with no cloning or autoplay and a visible zero-card greeting.',
    variations: []
  },
  authoringContractStatus: 'backend-owned',
  renderingReadiness: {
    frontend: 'decorator-available',
    runtimeDataContract: 'implemented',
    dataHandler: 'implemented',
    htmlRenderer: 'implemented',
    missing: []
  },
  sourcePaths: {
    directory: `../exl-academy/blocks/${PERSONALIZED_HERO}`,
    javascript: `../exl-academy/blocks/${PERSONALIZED_HERO}/${PERSONALIZED_HERO}.js`,
    css: `../exl-academy/blocks/${PERSONALIZED_HERO}/${PERSONALIZED_HERO}.css`,
    authoringDefinition: null
  }
}

const OUTLINE_DESCRIPTOR = {
  name: COURSE_OUTLINE,
  category: 'personalized',
  description: 'Internal source-bound synthetic course outline with explicit curriculum hierarchy and truthful non-ready previews.',
  plannerEligible: false,
  eligibilityReason: 'Backend-only rendering contract; Gemini and live My Hub activation require a separately approved frontend integration.',
  repeatable: false,
  renderingMode: 'backend-only',
  dataRequirements: [
    'Phase 27 validated selected context, explicit curriculum dataset/reference contexts and optional trusted exact instance/enrollment selection.',
    'Canonical learner/program binding, supplied per-level status/progress/order; no cohort, curriculum, media or navigation inference.'
  ],
  domContract: {
    rows: 'One H2 header, followed by source-ordered H3 section and H4 lesson/activity rows; non-ready previews have header only.',
    cells: 'Exactly four direct DIV cells on every row: content, named P/STRONG facts, explicit child-ID list, approved action.',
    behavior: 'Backend raw contract only; frontend parser, decorator, CSS and accordion are not implemented.',
    variations: []
  },
  authoringContractStatus: 'backend-owned',
  renderingReadiness: {
    frontend: 'not-implemented',
    runtimeDataContract: 'implemented',
    dataHandler: 'implemented',
    htmlRenderer: 'implemented',
    implementationPaths: {
      dataHandler: 'actions/eds-block-orchestrator/course-outline.js',
      jsonPopulator: 'actions/eds-block-populator/course-outline.js',
      htmlRenderer: 'actions/eds-html-renderer/learning-renderers.js'
    },
    missing: ['Frontend strict parser, EDS decorator and stylesheet require Phase 29 approval.']
  },
  sourcePaths: { directory: null, javascript: null, css: null, authoringDefinition: null }
}

const COHORT_DESCRIPTOR = {
  ...HERO_DESCRIPTOR,
  name: SUGGESTED_COHORTS,
  description: 'Mandatory upcoming/in-progress synthetic cohort suggestions, never enrollment evidence. AI may position but not omit this section.',
  eligibilityReason: 'Mandatory content; the page planner may position it among optional sections but cannot select its items.',
  dataRequirements: ['Validated synthetic cohort detail records; catalog suggestions never establish learner enrollment.'],
  domContract: {
    rows: 'One H2/notice row followed by zero to fifty ordered cohort rows.',
    cells: 'One intro cell; three item cells: H3/description, named source facts, exact internal cohort link.',
    behavior: 'Accessible native horizontal carousel; empty catalogs remain explicit and do not create placeholder cards.',
    variations: []
  },
  sourcePaths: {
    directory: `../exl-academy/blocks/${SUGGESTED_COHORTS}`,
    javascript: `../exl-academy/blocks/${SUGGESTED_COHORTS}/${SUGGESTED_COHORTS}.js`,
    css: `../exl-academy/blocks/${SUGGESTED_COHORTS}/${SUGGESTED_COHORTS}.css`,
    authoringDefinition: null
  }
}

const COLLECTION_DESCRIPTORS = COLLECTION_BLOCKS.map(name => ({
  ...COHORT_DESCRIPTOR,
  name,
  description: name === RECOMMENDED_LEARNINGS
    ? 'Mandatory profile/history-matched catalog suggestions, excluding enrolled/completed learning. AI may position but not omit this section.'
    : 'Mandatory existing active program enrollments with exact recorded progress, not invented custom paths. AI may position but not omit this section.',
  eligibilityReason: 'Mandatory content; the page planner may position it among optional sections but cannot select its items.',
  dataRequirements: ['Validated synthetic catalog selections or explicit active program enrollments; no inferred activity.'],
  domContract: {
    rows: 'One H2/notice row followed by zero to fifty ordered learning cards.',
    cells: 'One intro cell; three item cells: H3/description, named source facts, optional verified course link.',
    behavior: 'Accessible native horizontal carousel with an explicit empty state and exact supplied program progress.',
    variations: []
  },
  sourcePaths: {
    directory: `../exl-academy/blocks/${name}`,
    javascript: `../exl-academy/blocks/${name}/${name}.js`,
    css: `../exl-academy/blocks/${name}/${name}.css`,
    authoringDefinition: null
  }
}))

module.exports = { LEARNING_DESCRIPTORS, HERO_DESCRIPTOR, OUTLINE_DESCRIPTOR, COHORT_DESCRIPTOR, COLLECTION_DESCRIPTORS }
