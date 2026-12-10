/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const assert = require('node:assert/strict')

const ID = /^\d{6}$/
const STATUSES = Object.freeze(['COMPLETED', 'IN_PROGRESS', 'UPCOMING'])
const DATE = /^\d{4}-\d{2}-\d{2}$/
const COHORT_FIELDS = [
  'schemaVersion', 'demoOnly', 'source', 'id', 'title', 'shortDescription', 'description', 'purpose', 'audience',
  'expectations', 'category', 'status', 'startDate', 'endDate', 'duration', 'deliveryFormat', 'learningObjectives',
  'skills', 'topics', 'prerequisites', 'programId', 'courseIds', 'schedule'
]
const COURSE_FIELDS = [
  'schemaVersion', 'demoOnly', 'source', 'id', 'catalogCourseId', 'title', 'shortDescription', 'description',
  'audience', 'category', 'difficultyLevel', 'duration', 'deliveryFormat', 'learningObjectives', 'skills', 'topics',
  'prerequisites', 'modules', 'associatedCohortIds'
]
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value)

function fields (value, names, label) {
  assert.ok(isRecord(value), `${label} must be an object`)
  assert.ok(Reflect.ownKeys(value).length === names.length && names.every(name => Object.hasOwn(value, name)),
    `${label} has missing or unexpected fields`)
}

function text (value, label) {
  assert.ok(typeof value === 'string' && value.trim().length >= 3, `${label} must contain meaningful text`)
  assert.ok(!/[<>]|https?:\/\/|(?:javascript|data):|access_token|cp_oauth_jwt|bearer\s/i.test(value),
    `${label} must not contain markup, external URLs or credential markers`)
}

function textList (value, label, minimum = 1) {
  assert.ok(Array.isArray(value) && value.length >= minimum, `${label} must be an array of at least ${minimum}`)
  value.forEach(item => text(item, label))
  assert.equal(new Set(value).size, value.length, `${label} must not contain duplicates`)
}

function date (value, label) {
  assert.ok(typeof value === 'string' && DATE.test(value), `${label} must be a YYYY-MM-DD date`)
  const parsed = new Date(`${value}T00:00:00.000Z`)
  assert.ok(!Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value), `${label} must be a real date`)
  return parsed.getTime()
}

function duration (value, units, label) {
  fields(value, ['value', 'unit'], label)
  assert.ok(Number.isSafeInteger(value.value) && value.value > 0, `${label} value must be a positive integer`)
  assert.ok(units.includes(value.unit), `${label} unit is not supported`)
}

function markers (record, label) {
  assert.equal(record.schemaVersion, 1, `${label} schemaVersion must be 1`)
  assert.equal(record.demoOnly, true, `${label} must be marked demoOnly`)
  assert.equal(record.source, 'synthetic-demo', `${label} must be marked synthetic-demo`)
}

function ids (list, label) {
  assert.ok(Array.isArray(list) && list.length >= 1, `${label} must be a non-empty array`)
  list.forEach(id => assert.ok(typeof id === 'string' && ID.test(id), `${label} contains an invalid ID`))
  assert.equal(new Set(list).size, list.length, `${label} must not contain duplicates`)
}

/**
 * Validates the synthetic cohort and course detail datasets against each other and the existing catalog.
 * Rejects invalid data; nothing is corrected.
 * @param {{cohortFile: object, courseFile: object, catalog: object}} input Parsed fixture files.
 * @returns {{cohorts: Map<string, object>, courses: Map<string, object>}} Records by route ID.
 */
function validateDetailData ({ cohortFile, courseFile, catalog }) {
  assert.ok(isRecord(cohortFile) && isRecord(courseFile) && isRecord(catalog), 'Detail inputs must be objects')
  for (const [file, key] of [[cohortFile, 'cohorts'], [courseFile, 'courses']]) {
    markers(file, `${key} file`)
    text(file.notice, `${key} notice`)
    assert.ok(Array.isArray(file[key]) && file[key].length === 10, `${key} file must contain exactly ten records`)
  }
  const asOf = date(cohortFile.statusAsOfDate, 'statusAsOfDate')
  const catalogCourses = new Map(catalog.courses.map(course => [course.id, course]))
  assert.equal(catalogCourses.size, catalog.courses.length, 'Catalog course IDs must be unique')
  const programIds = new Set(catalog.learningPrograms.map(program => program.id))

  const courses = new Map()
  for (const course of courseFile.courses) {
    fields(course, COURSE_FIELDS, 'Course detail')
    markers(course, `Course ${course.id}`)
    assert.ok(typeof course.id === 'string' && ID.test(course.id), 'Course route ID must be six digits')
    assert.ok(!courses.has(course.id), `Duplicate course route ID ${course.id}`)
    const canonical = catalogCourses.get(course.catalogCourseId)
    assert.ok(canonical, `Course ${course.id} must reference an existing catalog course`)
    assert.ok([...courses.values()].every(other => other.catalogCourseId !== course.catalogCourseId),
      `Catalog course ${course.catalogCourseId} must map to one route ID`)
    assert.equal(course.title, canonical.title, `Course ${course.id} must keep the catalog title`)
    assert.equal(course.category, canonical.category, `Course ${course.id} must keep the catalog category`)
    assert.equal(course.difficultyLevel, canonical.difficulty, `Course ${course.id} must keep the catalog difficulty`)
    assert.equal(course.deliveryFormat, canonical.deliveryFormat, `Course ${course.id} must keep the catalog format`)
    duration(course.duration, ['minutes'], `Course ${course.id} duration`)
    assert.equal(course.duration.value, canonical.durationMinutes, `Course ${course.id} must keep the catalog duration`)
    assert.deepEqual(course.prerequisites, canonical.prerequisites, `Course ${course.id} must keep catalog prerequisites`)
    for (const prerequisite of course.prerequisites) {
      assert.ok(catalogCourses.has(prerequisite), `Course ${course.id} prerequisite must exist in the catalog`)
    }
    ['shortDescription', 'description', 'audience'].forEach(name => text(course[name], `Course ${course.id} ${name}`))
    ;['learningObjectives', 'skills', 'topics'].forEach(name => textList(course[name], `Course ${course.id} ${name}`))
    assert.ok(Array.isArray(course.modules) && course.modules.length >= 2, `Course ${course.id} needs at least two modules`)
    course.modules.forEach((module, index) => {
      fields(module, ['id', 'title', 'description', 'topics'], 'Course module')
      assert.equal(module.id, `module-${index + 1}`, 'Module IDs must be sequential')
      text(module.title, 'Module title')
      text(module.description, 'Module description')
      textList(module.topics, 'Module topics')
    })
    ids(course.associatedCohortIds, `Course ${course.id} associatedCohortIds`)
    courses.set(course.id, course)
  }

  const cohorts = new Map()
  for (const cohort of cohortFile.cohorts) {
    fields(cohort, COHORT_FIELDS, 'Cohort detail')
    markers(cohort, `Cohort ${cohort.id}`)
    assert.ok(typeof cohort.id === 'string' && ID.test(cohort.id), 'Cohort route ID must be six digits')
    assert.ok(!cohorts.has(cohort.id), `Duplicate cohort route ID ${cohort.id}`)
    ;['title', 'shortDescription', 'description', 'purpose', 'audience', 'category', 'deliveryFormat']
      .forEach(name => text(cohort[name], `Cohort ${cohort.id} ${name}`))
    ;['expectations', 'learningObjectives', 'skills', 'topics'].forEach(name => textList(cohort[name], `Cohort ${cohort.id} ${name}`))
    textList(cohort.prerequisites, `Cohort ${cohort.id} prerequisites`, 0)
    assert.ok(STATUSES.includes(cohort.status), `Cohort ${cohort.id} has an unsupported status`)
    const start = date(cohort.startDate, `Cohort ${cohort.id} startDate`)
    const end = date(cohort.endDate, `Cohort ${cohort.id} endDate`)
    assert.ok(start < end, `Cohort ${cohort.id} must end after it starts`)
    duration(cohort.duration, ['weeks'], `Cohort ${cohort.id} duration`)
    assert.equal(Math.ceil((end - start + 86400000) / (7 * 86400000)), cohort.duration.value,
      `Cohort ${cohort.id} duration must match its dates`)
    const expected = asOf < start ? 'UPCOMING' : (asOf > end ? 'COMPLETED' : 'IN_PROGRESS')
    assert.equal(cohort.status, expected, `Cohort ${cohort.id} status must match its dates`)
    assert.ok(cohort.programId === null || programIds.has(cohort.programId),
      `Cohort ${cohort.id} must reference an existing catalog program or null`)
    ids(cohort.courseIds, `Cohort ${cohort.id} courseIds`)
    for (const courseId of cohort.courseIds) {
      const course = courses.get(courseId)
      assert.ok(course, `Cohort ${cohort.id} references unknown course ${courseId}`)
      assert.ok(course.associatedCohortIds.includes(cohort.id), `Cohort ${cohort.id} and course ${courseId} must be reciprocal`)
    }
    assert.ok(Array.isArray(cohort.schedule) && cohort.schedule.length > 0, `Cohort ${cohort.id} needs a schedule`)
    cohort.schedule.forEach(entry => {
      fields(entry, ['weeks', 'courseId', 'focus'], 'Cohort schedule entry')
      text(entry.weeks, 'Schedule weeks')
      text(entry.focus, 'Schedule focus')
      assert.ok(cohort.courseIds.includes(entry.courseId), 'Schedule must reference only the cohort courses')
    })
    assert.deepEqual(cohort.schedule.map(entry => entry.courseId), cohort.courseIds, 'Schedule must follow the course sequence')
    cohorts.set(cohort.id, cohort)
  }
  for (const course of courses.values()) {
    for (const cohortId of course.associatedCohortIds) {
      const cohort = cohorts.get(cohortId)
      assert.ok(cohort, `Course ${course.id} references unknown cohort ${cohortId}`)
      assert.ok(cohort.courseIds.includes(course.id), `Course ${course.id} and cohort ${cohortId} must be reciprocal`)
    }
  }
  return { cohorts, courses }
}

module.exports = { validateDetailData, ID }
