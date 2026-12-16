/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const assert = require('node:assert/strict')
const { PERSONALIZED_HERO, check, fields, array, text } = require('./learning-blocks')
const { COLLECTION_BLOCKS } = require('./learning-collections')

const SUGGESTED_COHORTS = 'suggested-cohorts'
const DEFAULT_BLOCKS = Object.freeze([PERSONALIZED_HERO, SUGGESTED_COHORTS, ...COLLECTION_BLOCKS])
const MAX_PAGE_SECTIONS = DEFAULT_BLOCKS.length + 5
const COHORT_HEADING = 'Suggested Cohorts'
const COHORT_NOTICE = 'Catalog suggestions, not learner enrollments.'
const COHORT_LABELS = Object.freeze({
  id: 'Cohort ID', category: 'Category', duration: 'Duration', status: 'Cohort status'
})

function validateSuggestedCohortsData (data) {
  fields(data, ['heading', 'notice', 'items'])
  check(data.heading === COHORT_HEADING && data.notice === COHORT_NOTICE, 'Invalid cohort header or notice.')
  array(data.items)
  check(data.items.length <= 50, 'Cohort suggestions exceed the bounded catalog size.')
  const ids = new Set()
  for (const item of data.items) {
    fields(item, ['id', 'title', 'description', 'category', 'duration', 'status'])
    check(typeof item.id === 'string' && /^\d{6}$/.test(item.id) && !ids.has(item.id), 'Invalid or duplicate cohort ID.')
    ids.add(item.id)
    for (const name of ['title', 'description', 'category', 'duration']) text(item[name])
    check(['UPCOMING', 'IN_PROGRESS'].includes(item.status), 'Suggestions require an upcoming or in-progress cohort.')
  }
  return data
}

function buildSuggestedCohortsData (details) {
  return validateSuggestedCohortsData({
    heading: COHORT_HEADING,
    notice: COHORT_NOTICE,
    items: [...details.cohorts.values()].filter(item => item.status !== 'COMPLETED').map(item => ({
      id: item.id, title: item.title, description: item.shortDescription, category: item.category,
      duration: `${item.duration.value} ${item.duration.unit}`, status: item.status
    }))
  })
}

const cell = content => ({ content })
const row = cells => ({ cells: cells.map(cell) })
const heading = (level, value) => ({ type: 'heading', level, text: value })
const paragraph = value => ({ type: 'paragraph', text: value })

function populateSuggestedCohorts (data) {
  validateSuggestedCohortsData(data)
  return {
    rows: [
      row([[heading(2, data.heading), paragraph(data.notice)]]),
      ...data.items.map(item => row([
        [heading(3, item.title), paragraph(item.description)],
        [{ type: 'facts', entries: Object.entries(COHORT_LABELS).map(([field, label]) => ({ label, value: item[field] })) }],
        [{ type: 'link', href: `/cohort/${item.id}`, text: 'View cohort' }]
      ]))
    ]
  }
}

function readSuggestedCohortsJson (json) {
  fields(json, ['rows'])
  array(json.rows)
  check(json.rows.length >= 1 && json.rows.length <= 51, 'Missing or excessive cohort rows.')
  const data = {
    heading: json.rows[0]?.cells?.[0]?.content?.[0]?.text,
    notice: json.rows[0]?.cells?.[0]?.content?.[1]?.text,
    items: json.rows.slice(1).map(item => ({
      title: item?.cells?.[0]?.content?.[0]?.text,
      description: item?.cells?.[0]?.content?.[1]?.text,
      ...Object.fromEntries(Object.keys(COHORT_LABELS).map((field, index) =>
        [field, item?.cells?.[1]?.content?.[0]?.entries?.[index]?.value]))
    }))
  }
  validateSuggestedCohortsData(data)
  let matches = true
  try {
    assert.deepEqual(structuredClone(json), structuredClone(populateSuggestedCohorts(data)))
  } catch (error) {
    if (!(error instanceof assert.AssertionError)) throw error
    matches = false
  }
  check(matches, 'Cohort JSON must preserve exact fields, labels and internal links.')
  return data
}

module.exports = {
  SUGGESTED_COHORTS, DEFAULT_BLOCKS, MAX_PAGE_SECTIONS, COHORT_HEADING, COHORT_NOTICE, COHORT_LABELS,
  validateSuggestedCohortsData, buildSuggestedCohortsData, populateSuggestedCohorts, readSuggestedCohortsJson
}
