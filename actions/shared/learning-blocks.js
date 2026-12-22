/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const LEARNING_FIELDS = Object.freeze({
  'learning-spotlight': ['kind', 'loId', 'title', 'description', 'category', 'difficulty', 'durationMinutes', 'image', 'action', 'secondaryAction'],
  'learning-stats': ['metric', 'label', 'value', 'supporting'],
  'continue-learning': ['loId', 'title', 'description', 'category', 'difficulty', 'durationMinutes', 'deliveryFormat', 'state', 'progressPercent', 'image', 'action'],
  'recommended-learning': ['kind', 'loId', 'title', 'description', 'category', 'difficulty', 'durationMinutes', 'skills', 'deliveryFormat', 'reason', 'image', 'action'],
  'learning-path': ['kind', 'loId', 'title', 'description', 'state', 'progressPercent', 'access', 'prerequisites', 'action'],
  'skills-development': ['skill', 'category', 'description', 'evidence', 'related', 'score', 'scoreScale', 'assessedAt', 'practiceLabel', 'provenance', 'action'],
  'explore-categories': ['category', 'description', 'courseCount', 'subcategories', 'image', 'action'],
  achievements: ['title', 'description', 'type', 'loId', 'relatedLearning', 'state', 'awardedAt', 'certificateStatus', 'certificateId', 'provenance', 'image', 'action']
})
const LEARNING_BLOCKS = Object.freeze(Object.keys(LEARNING_FIELDS))
const PERSONALIZED_HERO = 'personalized-hero-carousel'
const HERO_COHORT_LABELS = Object.freeze({
  learnerId: 'Cohort learner ID', id: 'Cohort ID', title: 'Cohort title',
  status: 'Cohort learner status', progressPercent: 'Cohort progress (%)',
  weekProgress: 'Cohort weekly progress (%)', source: 'Cohort source'
})
const HERO_ITEM_FIELDS = Object.freeze([
  'id', 'kind', 'loId', 'title', 'description', 'category', 'durationMinutes',
  'state', 'progressPercent', 'type', 'relatedLearning', 'awardedAt', 'provenance',
  'image', 'action', 'secondaryAction'
])
const HEADINGS = Object.freeze({
  'learning-spotlight': 'Learning spotlight',
  'learning-stats': 'Learning stats',
  'continue-learning': 'Continue learning',
  'recommended-learning': 'Recommended learning',
  'learning-path': 'Learning path',
  'skills-development': 'Skills development',
  'explore-categories': 'Explore categories',
  achievements: 'Achievements'
})
const FACT_LABELS = Object.freeze({
  id: 'Slide ID', schemaVersion: 'Hero schema version', status: 'Hero status',
  kind: 'Kind', loId: 'Learning object ID', category: 'Category', difficulty: 'Difficulty',
  durationMinutes: 'Duration (minutes)', deliveryFormat: 'Learning format', state: 'State',
  progressPercent: 'Progress (%)', skills: 'Skills covered', reason: 'Recommendation context',
  access: 'Access', evidence: 'Evidence', score: 'Assessment score', scoreScale: 'Assessment scale',
  assessedAt: 'Assessed at', practiceLabel: 'Practice label', provenance: 'Source',
  courseCount: 'Course count', subcategories: 'Subcategories', type: 'Award type',
  relatedLearning: 'Related learning', awardedAt: 'Awarded at', certificateStatus: 'Certificate status',
  certificateId: 'Certificate ID'
})
const CATEGORIES = Object.freeze([
  'Technology', 'Business', 'Leadership', 'Data & AI', 'Design & UX', 'Marketing', 'Project Management'
])
const EVIDENCE = Object.freeze(['PROFILE_DECLARATION', 'INTEREST', 'GOAL', 'COURSE_COMPLETION', 'ASSESSMENT'])
const METRICS = Object.freeze([
  ['enrolled-courses', 'Enrolled courses (not started)'],
  ['started-courses', 'Started courses'],
  ['completed-courses', 'Completed courses'],
  ['active-programs', 'Active learning programs'],
  ['completed-programs', 'Completed learning programs'],
  ['recorded-learning-hours', 'Recorded learning hours'],
  ['assessed-skills', 'Assessed skills']
])
const EMPTY_REASONS = Object.freeze({
  'learning-spotlight': 'no_featured_learning',
  'continue-learning': 'no_started_courses',
  'recommended-learning': 'no_recommendations',
  'learning-path': 'no_enrolled_learning_program',
  'skills-development': 'no_skill_records',
  achievements: 'no_explicit_achievements'
})
const REQUIRED = Object.freeze({
  'learning-spotlight': ['kind', 'loId', 'title'],
  'learning-stats': ['metric', 'label', 'value'],
  'continue-learning': ['loId', 'title', 'state', 'progressPercent'],
  'recommended-learning': ['kind', 'loId', 'title'],
  'learning-path': ['kind', 'title'],
  'skills-development': ['skill', 'evidence'],
  'explore-categories': ['category'],
  achievements: ['title', 'type', 'loId', 'relatedLearning', 'state', 'provenance']
})
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value)

class LearningBlockError extends Error {
  constructor (message) {
    super(message)
    this.name = 'LearningBlockError'
    this.code = 'EDS_LEARNING_BLOCK_INVALID'
  }
}

function check (condition, message) {
  if (!condition) throw new LearningBlockError(message)
}

function fields (value, required, optional = []) {
  check(isRecord(value), 'Expected a learning-data object.')
  const allowed = new Set([...required, ...optional])
  check(required.every(key => Object.hasOwn(value, key)) &&
    Reflect.ownKeys(value).every(key => typeof key === 'string' && allowed.has(key) &&
      Object.hasOwn(Object.getOwnPropertyDescriptor(value, key), 'value')),
  'Learning data contains missing, unknown or non-data fields.')
}

function array (value) {
  check(Array.isArray(value) && Reflect.ownKeys(value).length === value.length + 1 &&
    [...value].every((item, index) => Object.hasOwn(value, index)), 'Expected a dense learning-data array.')
}

function text (value, blank = false) {
  check(typeof value === 'string' && (blank || value.trim().length > 0), 'Expected supplied text.')
}

function numeric (value, { min = 0, max = Infinity, integer = false, nullable = false } = {}) {
  if (nullable && value === null) return
  check(typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max &&
    (!integer || Number.isSafeInteger(value)), 'Invalid supplied learning number.')
}

function choices (value, allowed, nullable = false) {
  check((nullable && value === null) || allowed.includes(value), 'Unsupported supplied learning value.')
}

function textList (value, allowed) {
  array(value)
  value.forEach(item => {
    text(item)
    check(!item.includes(','), 'Comma-separated fact labels cannot contain embedded commas.')
    if (allowed) choices(item, allowed)
  })
  check(new Set(value).size === value.length, 'Duplicate supplied list values.')
}

function date (value) {
  text(value)
  check(/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}\.\d{3}Z)?$/.test(value), 'Invalid supplied ISO date.')
  const parsed = new Date(value)
  check(Number.isFinite(parsed.getTime()) &&
    (value.length === 10 ? parsed.toISOString().slice(0, 10) : parsed.toISOString()) === value,
  'Invalid supplied calendar date.')
}

function reference (id, kind) {
  text(id)
  check(/^(course|learningProgram):[A-Za-z0-9_-]+$/.test(id) &&
    (!kind || id.startsWith(`${kind}:`)), 'Invalid learning-object ID or kind.')
}

function internalUrl (href, image = false) {
  text(href)
  check(href === href.trim() && ![...href].some(char => char.charCodeAt(0) <= 32 || /[\\<>"']/.test(char)),
    'Invalid internal URL characters.')
  check((href.startsWith('/') && !href.startsWith('//')) ||
    (!image && href.startsWith('#') && href.length > 1), 'Only supplied root-relative or navigation-fragment URLs are allowed.')
}

function action (value) {
  fields(value, ['href', 'label'])
  internalUrl(value.href)
  text(value.label)
  check(value.label !== value.href && !/^https?:\/\//i.test(value.label), 'A supplied action needs descriptive text.')
}

function image (value) {
  fields(value, ['src', 'alt'])
  internalUrl(value.src, true)
  text(value.alt, true)
}

function learningReferences (value) {
  array(value)
  const seen = new Set()
  value.forEach(item => {
    fields(item, ['kind', 'loId', 'title'])
    choices(item.kind, ['course', 'learningProgram'])
    reference(item.loId, item.kind)
    text(item.title)
    check(!seen.has(item.loId), 'Duplicate related learning reference.')
    seen.add(item.loId)
  })
}

function titleField (block) {
  return block === 'skills-development' ? 'skill' : block === 'explore-categories' ? 'category' : 'title'
}

function thirdCell (block) {
  return block === 'learning-path' ? 'prerequisites' : block === 'skills-development' ? 'related' : 'image'
}

function factFields (block) {
  return (block === PERSONALIZED_HERO ? HERO_ITEM_FIELDS : LEARNING_FIELDS[block]).filter(field => ![
    titleField(block), 'description', 'image', 'action', 'secondaryAction', 'prerequisites', 'related'
  ].includes(field))
}

function validateLearningItem (block, item) {
  fields(item, REQUIRED[block], LEARNING_FIELDS[block].filter(field => !REQUIRED[block].includes(field)))
  for (const field of ['title', 'description', 'skill', 'reason', 'relatedLearning', 'supporting', 'label']) {
    if (Object.hasOwn(item, field)) text(item[field], ['description', 'supporting'].includes(field))
  }
  for (const field of ['action', 'secondaryAction']) if (Object.hasOwn(item, field)) action(item[field])
  check(!Object.hasOwn(item, 'secondaryAction') || Object.hasOwn(item, 'action'),
    'A secondary action cannot be silently promoted to the primary position.')
  if (Object.hasOwn(item, 'image')) image(item.image)
  if (Object.hasOwn(item, 'category')) {
    if (block === 'skills-development') text(item.category)
    else choices(item.category, CATEGORIES)
  }
  if (Object.hasOwn(item, 'difficulty')) choices(item.difficulty, ['Beginner', 'Intermediate', 'Advanced'])
  if (Object.hasOwn(item, 'deliveryFormat')) choices(item.deliveryFormat, ['On-Demand', 'VILT', 'Instructor-Led', 'Blended'])
  if (Object.hasOwn(item, 'durationMinutes')) numeric(item.durationMinutes, { min: 1, integer: true })
  for (const field of ['skills', 'subcategories']) if (Object.hasOwn(item, field)) textList(item[field])
  for (const field of ['prerequisites', 'related']) if (Object.hasOwn(item, field)) learningReferences(item[field])
  if (['learning-spotlight', 'recommended-learning'].includes(block)) {
    choices(item.kind, ['course', 'learningProgram'])
    reference(item.loId, item.kind)
  }
  if (block === 'continue-learning') reference(item.loId, 'course')
  if (['continue-learning', 'learning-path'].includes(block)) {
    if (Object.hasOwn(item, 'state')) choices(item.state, block === 'continue-learning'
      ? ['STARTED'] : ['ENROLLED', 'STARTED', 'COMPLETED', 'UNAVAILABLE'], block === 'learning-path')
    if (Object.hasOwn(item, 'progressPercent')) {
      numeric(item.progressPercent, { max: 100, nullable: block === 'learning-path' })
      if (item.progressPercent !== null) check(
        (item.state !== 'ENROLLED' || item.progressPercent === 0) &&
        (item.state !== 'STARTED' || (item.progressPercent > 0 && item.progressPercent < 100)) &&
        (item.state !== 'COMPLETED' || item.progressPercent === 100) &&
        item.state !== 'UNAVAILABLE', 'State and supplied progress disagree.')
    }
  }
  if (block === 'learning-path') {
    choices(item.kind, ['summary', 'course', 'module', 'milestone'])
    if (['summary', 'course'].includes(item.kind)) reference(item.loId, item.kind === 'summary' ? 'learningProgram' : 'course')
    else if (item.loId !== undefined && item.loId !== null) {
      check(item.kind === 'module', 'Milestones cannot invent catalog references.')
      reference(item.loId, 'course')
    }
    if (Object.hasOwn(item, 'access')) {
      choices(item.access, ['AVAILABLE', 'LOCKED', 'UNAVAILABLE'])
      check(item.access === 'AVAILABLE' || !Object.hasOwn(item, 'action'), 'Unavailable steps cannot have enabled actions.')
    }
  }
  if (block === 'learning-stats') {
    choices(item.metric, METRICS.map(([id]) => id))
    numeric(item.value, { integer: item.metric !== 'recorded-learning-hours', nullable: true })
  }
  if (block === 'explore-categories' && Object.hasOwn(item, 'courseCount')) {
    numeric(item.courseCount, { integer: true, nullable: true })
  }
  if (block === 'skills-development') {
    textList(item.evidence, EVIDENCE)
    check(item.evidence.length > 0, 'Skill evidence is required.')
    const assessmentFields = ['score', 'scoreScale', 'assessedAt', 'practiceLabel', 'provenance']
    const supplied = assessmentFields.filter(field => item[field] !== undefined && item[field] !== null)
    if (supplied.length) {
      check(supplied.length === 5 && item.evidence.includes('ASSESSMENT'), 'Partial or unsupported assessment evidence.')
      numeric(item.scoreScale, { min: 1 })
      numeric(item.score, { max: item.scoreScale })
      date(item.assessedAt)
      text(item.practiceLabel)
      check(item.provenance === 'synthetic-demo', 'Assessment provenance must be synthetic practice.')
    }
  }
  if (block === 'achievements') {
    choices(item.type, ['COURSE_COMPLETION', 'PROGRAM_COMPLETION'])
    reference(item.loId, item.type === 'COURSE_COMPLETION' ? 'course' : 'learningProgram')
    check(item.state === 'COMPLETED' && item.provenance === 'synthetic-demo', 'Awards require explicit synthetic completion evidence.')
    if (Object.hasOwn(item, 'awardedAt')) date(item.awardedAt)
    if (Object.hasOwn(item, 'certificateStatus')) choices(item.certificateStatus, ['UNAVAILABLE', 'SYNTHETIC_COMPLETION_RECORD'])
    if (item.certificateStatus === 'SYNTHETIC_COMPLETION_RECORD') {
      check(typeof item.certificateId === 'string' && /^certificate:[A-Za-z0-9:_-]+$/.test(item.certificateId),
        'Internal completion records require an explicit certificate ID.')
    } else check(item.certificateId === undefined || item.certificateId === null, 'Unsupported certificate claim.')
  }
}

function validateLearningData (block, data, empty = false) {
  check(LEARNING_BLOCKS.includes(block), 'Unknown learning block.')
  if (empty) {
    fields(data, ['items'])
    array(data.items)
    check(data.items.length === 0, 'Empty data cannot contain items.')
    return
  }
  fields(data, ['heading', 'items'], ['description'])
  text(data.heading)
  if (Object.hasOwn(data, 'description')) text(data.description)
  array(data.items)
  check(data.items.length > 0, 'Ready learning blocks require items.')
  data.items.forEach(item => validateLearningItem(block, item))
  if (block === 'learning-spotlight') check(data.items.length === 1, 'Spotlight requires one explicit feature.')
  if (block === 'learning-stats') {
    check(new Set(data.items.map(item => item.metric)).size === data.items.length, 'Duplicate metric identities.')
  }
  if (block === 'explore-categories') check(new Set(data.items.map(item => item.category)).size === data.items.length, 'Duplicate categories.')
  if (block === 'learning-path') {
    const summaries = data.items.filter(item => item.kind === 'summary')
    check(summaries.length <= 1 && (!summaries.length || data.items[0] === summaries[0]) &&
      data.items.some(item => item.kind !== 'summary'), 'A path needs ordered steps and at most one leading summary.')
  }
}

function validateHeroCohort (cohort) {
  fields(cohort, Object.keys(HERO_COHORT_LABELS))
  check(typeof cohort.learnerId === 'string' && typeof cohort.id === 'string' &&
    /^DEMO_USER_(?:\d{3}|01[1-4]_1)$/.test(cohort.learnerId) && /^\d{6}$/.test(cohort.id) &&
    cohort.source === 'synthetic-demo', 'Cohort highlights require explicit synthetic identities.')
  text(cohort.title)
  choices(cohort.status, ['NOT_STARTED', 'ON_TRACK', 'BEHIND', 'COMPLETED'])
  numeric(cohort.progressPercent, { max: 100 })
  array(cohort.weekProgress)
  check(cohort.weekProgress.length > 0 && cohort.weekProgress.length <= 12, 'Cohort weeks must be bounded and nonempty.')
  cohort.weekProgress.forEach(value => numeric(value, { max: 100 }))
  check(cohort.status === 'NOT_STARTED'
    ? cohort.progressPercent === 0 && cohort.weekProgress.every(value => value === 0)
    : cohort.status === 'COMPLETED'
      ? cohort.progressPercent === 100 && cohort.weekProgress.every(value => value === 100)
      : cohort.progressPercent > 0 && cohort.progressPercent < 100 && cohort.weekProgress.some(value => value < 100),
  'Cohort status contradicts its explicit progress.')
  return cohort
}

function validatePersonalizedHeroData (data) {
  fields(data, ['schemaVersion', 'heading', 'status', 'items'], ['description', 'cohort'])
  check(data.schemaVersion === (Object.hasOwn(data, 'cohort') ? 2 : 1), 'Invalid Hero schema version or cohort metadata.')
  if (Object.hasOwn(data, 'cohort')) validateHeroCohort(data.cohort)
  text(data.heading)
  choices(data.status, ['ready', 'empty', 'unavailable'])
  if (Object.hasOwn(data, 'description')) text(data.description)
  array(data.items)
  check(data.status === 'ready' ? data.items.length > 0 || Boolean(data.cohort)
    : data.items.length === 0 && Object.hasOwn(data, 'description'),
  'Hero status must describe its actual cards or a supplied zero-card message.')
  const ids = new Set()
  for (const item of data.items) {
    fields(item, ['id', 'kind', 'loId', 'title', 'state'],
      HERO_ITEM_FIELDS.filter(field => !['id', 'kind', 'loId', 'title', 'state'].includes(field)))
    choices(item.kind, ['course', 'learningProgram', 'achievement'])
    text(item.id)
    text(item.title)
    check(!ids.has(item.id), 'Duplicate Hero source identity.')
    ids.add(item.id)
    if (Object.hasOwn(item, 'description')) text(item.description, true)
    if (Object.hasOwn(item, 'category')) choices(item.category, CATEGORIES)
    if (Object.hasOwn(item, 'durationMinutes')) numeric(item.durationMinutes, { min: 1, integer: true })
    if (Object.hasOwn(item, 'image')) image(item.image)
    for (const field of ['action', 'secondaryAction']) if (Object.hasOwn(item, field)) action(item[field])
    check(!Object.hasOwn(item, 'secondaryAction') || Object.hasOwn(item, 'action'),
      'Hero secondary actions require their primary position.')
    if (item.kind === 'achievement') {
      check(/^achievement:[A-Za-z0-9:_-]+$/.test(item.id), 'Hero awards require an explicit achievement ID.')
      for (const field of ['type', 'relatedLearning', 'awardedAt', 'provenance']) {
        check(Object.hasOwn(item, field), 'Hero award evidence is incomplete.')
      }
      check(!Object.hasOwn(item, 'progressPercent') && !Object.hasOwn(item, 'durationMinutes'),
        'An award cannot invent enrollment progress or learning duration.')
      validateLearningItem('achievements', Object.fromEntries(Object.entries(item)
        .filter(([field]) => LEARNING_FIELDS.achievements.includes(field))))
    } else {
      reference(item.loId, item.kind)
      check(item.id === item.loId, 'Hero enrollment identity must preserve its source learning-object ID.')
      choices(item.state, item.kind === 'course' ? ['STARTED'] : ['ENROLLED', 'STARTED'])
      numeric(item.progressPercent, { max: 100 })
      check(item.state === 'ENROLLED' ? item.progressPercent === 0
        : item.progressPercent > 0 && item.progressPercent < 100,
      'Hero state and exact supplied progress disagree.')
      check(!['type', 'relatedLearning', 'awardedAt', 'provenance'].some(field => Object.hasOwn(item, field)),
        'Enrollment cards cannot manufacture achievement fields.')
    }
  }
}

module.exports = {
  LEARNING_FIELDS, LEARNING_BLOCKS, HEADINGS, FACT_LABELS, CATEGORIES, EVIDENCE, METRICS, EMPTY_REASONS,
  PERSONALIZED_HERO, HERO_ITEM_FIELDS, validatePersonalizedHeroData,
  HERO_COHORT_LABELS, validateHeroCohort,
  LearningBlockError, check, fields, array, text, numeric, date, reference, internalUrl, action, image,
  isRecord, titleField, thirdCell, factFields, validateLearningData
}
