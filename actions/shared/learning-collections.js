const { isDeepStrictEqual } = require('node:util')
const { check, fields, array, text, date, reference, action } = require('./learning-blocks')

const RECOMMENDED_LEARNINGS = 'recommended-learnings'
const PERSONALIZED_PATHS = 'personalized-learning-paths'
const COLLECTION_BLOCKS = Object.freeze([RECOMMENDED_LEARNINGS, PERSONALIZED_PATHS])
const COLLECTION_HEADINGS = Object.freeze({
  [RECOMMENDED_LEARNINGS]: 'Recommended Learnings',
  [PERSONALIZED_PATHS]: 'Personalized Learning Paths'
})
const COLLECTION_NOTICES = Object.freeze({
  [RECOMMENDED_LEARNINGS]: 'Catalog suggestions based on available profile or browsing signals; not enrollments.',
  [PERSONALIZED_PATHS]: 'Existing program enrollments; not live ALM or separately authored custom learning paths.'
})
const COLLECTION_LABELS = Object.freeze({
  kind: 'Kind', loId: 'Learning object ID', durationMinutes: 'Duration (minutes)', deliveryFormat: 'Learning format',
  category: 'Category', duration: 'Duration', cohortStatus: 'Cohort status',
  startDate: 'Start date', endDate: 'End date', state: 'State', progressPercent: 'Progress (%)'
})

function validateCollectionData (block, data) {
  check(COLLECTION_BLOCKS.includes(block), 'Unknown default learning collection.')
  fields(data, ['heading', 'notice', 'items'])
  check(data.heading === COLLECTION_HEADINGS[block] && data.notice === COLLECTION_NOTICES[block],
    'Default learning collections require their exact headers.')
  array(data.items)
  check(data.items.length <= 50, 'Too many collection cards.')
  const ids = new Set()
  for (const item of data.items) {
    fields(item, ['kind', 'loId', 'title'],
      ['description', 'durationMinutes', 'deliveryFormat', 'category', 'duration', 'cohortStatus',
        'startDate', 'endDate', 'state', 'progressPercent', 'action'])
    check(['course', 'learningProgram', 'cohort'].includes(item.kind), 'Invalid collection learning kind.')
    if (item.kind === 'cohort') check(/^cohort:\d{6}$/.test(item.loId), 'Invalid cohort reference.')
    else reference(item.loId, item.kind)
    check(!ids.has(item.loId), 'Duplicate collection learning reference.')
    ids.add(item.loId)
    text(item.title)
    if (Object.hasOwn(item, 'description')) text(item.description)
    if (Object.hasOwn(item, 'durationMinutes')) {
      check(Number.isFinite(item.durationMinutes) && item.durationMinutes >= 0, 'Invalid catalog duration.')
    }
    if (Object.hasOwn(item, 'deliveryFormat')) {
      if (item.kind === 'cohort') text(item.deliveryFormat)
      else check(['On-Demand', 'VILT', 'Instructor-Led', 'Blended'].includes(item.deliveryFormat), 'Invalid learning format.')
    }
    const cohortFields = ['category', 'duration', 'cohortStatus', 'startDate', 'endDate']
    if (item.kind === 'cohort') {
      check(block === RECOMMENDED_LEARNINGS && ['UPCOMING', 'IN_PROGRESS'].includes(item.cohortStatus),
        'Cohort recommendations require eligible source status.')
      for (const field of ['category', 'duration']) if (Object.hasOwn(item, field)) text(item[field])
      for (const field of ['startDate', 'endDate']) if (Object.hasOwn(item, field)) date(item[field])
      if (item.startDate && item.endDate) check(item.startDate <= item.endDate, 'Invalid cohort schedule.')
    } else {
      check(cohortFields.every(field => !Object.hasOwn(item, field)), 'Cohort facts require a cohort.')
    }
    if (block === PERSONALIZED_PATHS) {
      check(item.kind === 'learningProgram' && ['ENROLLED', 'STARTED'].includes(item.state) &&
        Number.isFinite(item.progressPercent) && (item.state === 'ENROLLED'
          ? item.progressPercent === 0 : item.progressPercent > 0 && item.progressPercent < 100),
      'Path cards require exact active program enrollment evidence.')
      check(!Object.hasOwn(item, 'action'), 'No live program-detail route is available.')
    } else {
      check(!Object.hasOwn(item, 'state') && !Object.hasOwn(item, 'progressPercent'),
        'Recommendations must not imply enrollment or progress.')
    }
    if (Object.hasOwn(item, 'action')) {
      action(item.action)
      check((item.kind === 'course' && /^\/course\/\d{6}$/.test(item.action.href) &&
        item.action.label === 'View course') || (item.kind === 'cohort' &&
        item.action.href === `/cohort/${item.loId.slice('cohort:'.length)}` &&
        item.action.label === 'View cohort'), 'Only verified detail links are supported.')
    }
    if (item.kind === 'cohort') check(Object.hasOwn(item, 'action'), 'Cohort recommendations require a destination.')
  }
  return data
}

function joined (context, kind, loId) {
  const catalog = kind === 'course' ? context.catalog.courses : context.catalog.learningPrograms
  const matches = catalog.filter(item => item.id === loId)
  check(matches.length === 1, 'Collection references must resolve to the correct catalog kind exactly once.')
  const item = matches[0]
  if (Object.hasOwn(item, 'description')) {
    check(typeof item.description === 'string', 'Catalog descriptions must be text when supplied.')
  }
  return {
    kind, loId, title: item.title,
    ...(typeof item.description === 'string' && item.description.trim() ? { description: item.description } : {}),
    ...(Object.hasOwn(item, 'durationMinutes') ? { durationMinutes: item.durationMinutes } : {}),
    ...(Object.hasOwn(item, 'deliveryFormat') ? { deliveryFormat: item.deliveryFormat } : {})
  }
}

function buildLearningCollections (context, recommendations, details, eligibleCohorts = new Set()) {
  array(recommendations)
  const active = new Set(context.activity.enrollments.map(item => item.loId))
  const suggestions = recommendations.map(selection => {
    check(!active.has(selection.loId), 'Recommendations cannot repeat enrolled or completed learning.')
    if (selection.kind === 'cohort') {
      const id = typeof selection.loId === 'string' && selection.loId.startsWith('cohort:')
        ? selection.loId.slice('cohort:'.length) : ''
      const cohort = details.cohorts?.get(id)
      check(eligibleCohorts.has(id) && cohort && ['UPCOMING', 'IN_PROGRESS'].includes(cohort.status),
        'Cohort recommendation lacks complete eligible activity evidence.')
      return {
        kind: 'cohort', loId: `cohort:${id}`, title: cohort.title, description: cohort.shortDescription,
        category: cohort.category, duration: `${cohort.duration.value} ${cohort.duration.unit}`,
        cohortStatus: cohort.status, deliveryFormat: cohort.deliveryFormat,
        startDate: cohort.startDate, endDate: cohort.endDate,
        action: { href: `/cohort/${id}`, label: 'View cohort' }
      }
    }
    const item = joined(context, selection.kind, selection.loId)
    if (item.kind === 'course') {
      const routes = [...details.courses.values()].filter(course => course.catalogCourseId === item.loId)
      check(routes.length <= 1, 'Ambiguous course-detail destination.')
      if (routes.length) item.action = { href: `/course/${routes[0].id}`, label: 'View course' }
    }
    return item
  })
  const paths = context.activity.enrollments
    .filter(item => item.type === 'learningProgram' && ['ENROLLED', 'STARTED'].includes(item.state))
    .map(item => ({
      ...joined(context, 'learningProgram', item.loId), state: item.state, progressPercent: item.progressPercent
    }))
  return Object.fromEntries(COLLECTION_BLOCKS.map((block, index) => [block, validateCollectionData(block, {
    heading: COLLECTION_HEADINGS[block], notice: COLLECTION_NOTICES[block], items: index === 0 ? suggestions : paths
  })]))
}

function validateLearningCollections (data, context, recommendations = []) {
  fields(data, COLLECTION_BLOCKS)
  const expected = buildLearningCollections(context, recommendations, { courses: new Map() })
  for (const block of COLLECTION_BLOCKS) {
    validateCollectionData(block, data[block])
    check(isDeepStrictEqual(structuredClone(data[block].items.map(item => {
      const source = { ...item }
      delete source.action
      return source
    })),
      structuredClone(expected[block].items)), 'Collection cards must preserve selected learner and catalog evidence.')
  }
  return data
}

function populateCollection (block, data) {
  validateCollectionData(block, data)
  return { rows: [
    { cells: [{ content: [{ type: 'heading', level: 2, text: data.heading }, { type: 'paragraph', text: data.notice }] }] },
    ...data.items.map(item => ({ cells: [
      { content: [{ type: 'heading', level: 3, text: item.title },
        ...(item.description ? [{ type: 'paragraph', text: item.description }] : [])] },
      { content: [{ type: 'facts', entries: Object.entries(COLLECTION_LABELS)
        .filter(([field]) => Object.hasOwn(item, field)).map(([field, label]) => ({ label, value: item[field] })) }] },
      { content: item.action ? [{ type: 'link', href: item.action.href, text: item.action.label }] : [] }
    ] }))
  ] }
}

function readCollectionJson (block, json) {
  fields(json, ['rows'])
  array(json.rows)
  check(json.rows.length >= 1 && json.rows.length <= 51, 'Missing or excessive default collection rows.')
  const data = {
    heading: json.rows[0]?.cells?.[0]?.content?.[0]?.text,
    notice: json.rows[0]?.cells?.[0]?.content?.[1]?.text,
    items: json.rows.slice(1).map(row => {
      const values = row?.cells?.[1]?.content?.[0]?.entries
      array(values)
      const result = {
        title: row?.cells?.[0]?.content?.[0]?.text,
        ...(row?.cells?.[0]?.content?.[1] ? { description: row.cells[0].content[1].text } : {}),
        ...Object.fromEntries(values.map(entry => [
          Object.keys(COLLECTION_LABELS).find(field => COLLECTION_LABELS[field] === entry.label), entry.value
        ]))
      }
      const link = row?.cells?.[2]?.content?.[0]
      if (link) result.action = { href: link.href, label: link.text }
      return result
    })
  }
  validateCollectionData(block, data)
  check(isDeepStrictEqual(structuredClone(json), structuredClone(populateCollection(block, data))),
    'Collection JSON must preserve exact fields and links.')
  return data
}

module.exports = {
  COLLECTION_BLOCKS, RECOMMENDED_LEARNINGS, PERSONALIZED_PATHS, COLLECTION_HEADINGS, COLLECTION_NOTICES,
  COLLECTION_LABELS, validateCollectionData, buildLearningCollections, validateLearningCollections,
  populateCollection, readCollectionJson
}
