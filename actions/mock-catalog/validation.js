/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const { validateCatalogReferences } = require('../mock-learner-context/validation')

const BASELINE_SHA256 = '39850cf6820aedb72f793546525d2daf916a16bedf4d52a01082d78956cf64fa'
const NOTICE = 'Demo-only expansion. Original records are preserved; new Demo-prefixed content is fictional, not official Adobe, EXL or third-party training.'
const CATEGORY_COUNTS = Object.freeze({
  Technology: 70,
  Business: 42,
  Leadership: 33,
  'Data & AI': 52,
  'Design & UX': 28,
  Marketing: 28,
  'Project Management': 28
})
const FORMATS = Object.freeze(['On-Demand', 'VILT', 'Instructor-Led', 'Blended'])
const DIFFICULTIES = Object.freeze(['Beginner', 'Intermediate', 'Advanced'])
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value)

function fields (value, names, label) {
  assert.ok(isRecord(value), `${label} must be an object`)
  assert.ok(Reflect.ownKeys(value).length === names.length && names.every(name => Object.hasOwn(value, name)),
    `${label} has missing or unexpected fields`)
}

function text (value, label, minimum = 1) {
  assert.ok(typeof value === 'string' && value.trim().length >= minimum, `${label} must contain meaningful text`)
  assert.ok(!/[<>]|https?:\/\/|(?:javascript|data):|access_token|cp_oauth_jwt|bearer\s/i.test(value),
    `${label} must not contain markup, external URLs or credential markers`)
}

function textList (value, label, minimum = 0) {
  assert.ok(Array.isArray(value) && value.length >= minimum, `${label} must be an array`)
  for (const item of value) text(item, label)
  assert.equal(new Set(value).size, value.length, `${label} must not contain duplicates`)
}

function duration (value, label) {
  assert.ok(Number.isSafeInteger(value) && value > 0, `${label} must be positive integer minutes`)
}

function validateExpandedCatalog (catalog) {
  fields(catalog, [
    'schemaVersion', 'catalogVersion', 'demoOnly', 'source', 'baselineSha256', 'notice', 'courses', 'learningPrograms'
  ], 'Expanded catalog')
  assert.equal(catalog.schemaVersion, 1, 'Unsupported expanded catalog schemaVersion')
  assert.equal(catalog.catalogVersion, 2, 'Unsupported catalogVersion')
  assert.equal(catalog.demoOnly, true, 'Expanded catalog must be demo-only')
  assert.equal(catalog.source, 'synthetic-demo-expansion', 'Invalid expanded catalog source')
  assert.equal(catalog.baselineSha256, BASELINE_SHA256, 'Invalid original catalog fingerprint')
  assert.equal(catalog.notice, NOTICE, 'Expanded catalog must explain its mixed provenance')
  const byId = validateCatalogReferences(catalog, { enrollments: [] })
  assert.equal(catalog.courses.length, 300, 'Expanded catalog must contain exactly 300 courses')
  assert.equal(catalog.learningPrograms.length, 30, 'Expanded catalog must contain exactly 30 learning programs')

  const original = { courses: catalog.courses.slice(0, 19), learningPrograms: catalog.learningPrograms.slice(0, 9) }
  const fingerprint = createHash('sha256').update(`${JSON.stringify(original, null, 2)}\n`).digest('hex')
  assert.equal(fingerprint, BASELINE_SHA256, 'Original catalog records or their order changed')

  const titles = new Set()
  for (const course of catalog.courses) {
    const title = course.title.trim().toLowerCase()
    assert.ok(!titles.has(title), `Duplicate course title: ${course.title}`)
    titles.add(title)
  }
  const categories = Object.fromEntries(Object.keys(CATEGORY_COUNTS).map(category => [category, 0]))
  const formats = Object.fromEntries(FORMATS.map(format => [format, 0]))
  const descriptions = new Set()
  for (const course of catalog.courses.slice(19)) {
    fields(course, [
      'id', 'title', 'description', 'typeLabel', 'category', 'subcategory', 'difficulty', 'durationMinutes',
      'skills', 'language', 'instructor', 'thumbnail', 'published', 'deliveryFormat', 'prerequisites', 'source'
    ], 'Synthetic course')
    assert.match(course.id, /^course:demo-v2-[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Invalid synthetic course ID')
    assert.ok(course.title.startsWith('Demo: '), 'Synthetic course title must be Demo-prefixed')
    text(course.title, 'Synthetic course title', 12)
    text(course.description, 'Synthetic course description', 100)
    assert.ok(!descriptions.has(course.description.trim().toLowerCase()), 'Synthetic course descriptions must not repeat')
    descriptions.add(course.description.trim().toLowerCase())
    assert.ok(Object.hasOwn(categories, course.category), 'Unknown synthetic course category')
    categories[course.category]++
    text(course.subcategory, 'Course subcategory')
    assert.ok(DIFFICULTIES.includes(course.difficulty), 'Unknown course difficulty')
    duration(course.durationMinutes, 'Course duration')
    textList(course.skills, 'Course skills', 1)
    assert.equal(course.language, 'en', 'Demo course language must be en')
    assert.equal(course.instructor, 'Fictional Demo Learning Team', 'Instructor must be a fictional team label')
    assert.equal(course.thumbnail, null, 'No approved thumbnail assets are available')
    assert.equal(course.published, true, 'Demo course availability must be explicit')
    assert.ok(FORMATS.includes(course.deliveryFormat), 'Unknown course delivery format')
    formats[course.deliveryFormat]++
    assert.equal(course.source, 'synthetic-demo', 'New course must be explicitly synthetic')
    textList(course.prerequisites, 'Course prerequisites')
    for (const id of course.prerequisites) {
      assert.equal(byId.get(id)?.type, 'course', `Prerequisite does not resolve to a course: ${id}`)
    }
  }
  for (const [category, count] of Object.entries(CATEGORY_COUNTS)) {
    assert.equal(categories[category], count, `Incorrect synthetic course allocation for ${category}`)
  }
  assert.ok(Object.values(formats).every(count => count > 0), 'Every supported delivery format must be represented')

  const visited = new Set()
  const visiting = new Set()
  function visit (id) {
    assert.ok(!visiting.has(id), `Circular prerequisite relationship: ${id}`)
    if (visited.has(id)) return
    visiting.add(id)
    for (const prerequisite of byId.get(id).item.prerequisites || []) visit(prerequisite)
    visiting.delete(id)
    visited.add(id)
  }
  for (const course of catalog.courses) visit(course.id)

  const programTitles = new Set()
  for (const program of catalog.learningPrograms) {
    const title = program.title.trim().toLowerCase()
    assert.ok(!programTitles.has(title), `Duplicate learning program title: ${program.title}`)
    programTitles.add(title)
  }
  let programCourseReferences = 0
  for (const program of catalog.learningPrograms.slice(9)) {
    fields(program, [
      'id', 'title', 'description', 'typeLabel', 'category', 'courseIds', 'learningObjectives', 'durationMinutes', 'source'
    ], 'Synthetic learning program')
    assert.match(program.id, /^learningProgram:demo-v2-[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Invalid synthetic program ID')
    assert.ok(program.title.startsWith('Demo Program: '), 'Synthetic program title must be Demo-prefixed')
    text(program.title, 'Synthetic program title', 20)
    text(program.description, 'Synthetic program description', 100)
    assert.ok(Object.hasOwn(categories, program.category), 'Unknown program category')
    assert.equal(program.source, 'synthetic-demo', 'New program must be explicitly synthetic')
    textList(program.courseIds, 'Program course sequence', 4)
    assert.ok(program.courseIds.length <= 8, 'Program sequence must contain 4-8 courses')
    textList(program.learningObjectives, 'Program learning objectives', 1)
    let total = 0
    for (const [index, id] of program.courseIds.entries()) {
      const course = byId.get(id)
      assert.equal(course?.type, 'course', `Program reference does not resolve to a course: ${id}`)
      assert.equal(course.item.category, program.category, 'Program courses must match its documented subject category')
      duration(course.item.durationMinutes, 'Program member duration')
      total += course.item.durationMinutes
      for (const prerequisite of course.item.prerequisites || []) {
        const earlier = program.courseIds.indexOf(prerequisite)
        assert.ok(earlier >= 0 && earlier < index, 'Program prerequisites must occur earlier in its explicit sequence')
      }
    }
    assert.equal(program.durationMinutes, total, 'Program duration must equal its course estimates, not learner time')
    programCourseReferences += program.courseIds.length
  }
  return {
    courses: 300,
    learningPrograms: 30,
    additionalCourses: 281,
    additionalPrograms: 21,
    categories: { ...categories, 'Uncategorized (preserved)': 19 },
    formats,
    programCourseReferences
  }
}

module.exports = { validateExpandedCatalog, BASELINE_SHA256, NOTICE, CATEGORY_COUNTS, FORMATS, DIFFICULTIES }
