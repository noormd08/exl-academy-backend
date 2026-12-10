/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const { AssertionError } = require('node:assert')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const { validateDetailData, ID } = require('./validation')

const FILES = Object.freeze([
  ['cohortFile', 'mocks/cohort-details.mock.json', 'Synthetic cohort details'],
  ['courseFile', 'mocks/course-details.mock.json', 'Synthetic course details'],
  ['catalog', 'mocks/for-you-catalog.v2.mock.json', 'Local learning catalog']
])

class DetailDataError extends Error {
  constructor (statusCode, code, message) {
    super(message)
    this.name = 'DetailDataError'
    this.statusCode = statusCode
    this.code = code
  }
}

/** Loads the three fixed local files and validates them; the caller never supplies a path. */
function loadDetailData ({ readFile = readFileSync } = {}) {
  const data = {}
  for (const [name, file, label] of FILES) {
    let source
    try {
      source = readFile(path.join(__dirname, '../..', file), 'utf8')
    } catch {
      throw new DetailDataError(503, `${name}:unavailable`, `${label} could not be loaded.`)
    }
    try {
      data[name] = JSON.parse(source)
    } catch {
      throw new DetailDataError(500, `${name}:invalid-json`, `${label} must contain valid JSON.`)
    }
  }
  try {
    return { ...validateDetailData(data), catalog: data.catalog }
  } catch (error) {
    if (error instanceof AssertionError) throw new DetailDataError(500, 'details:invalid', 'Synthetic detail data failed validation.')
    throw error
  }
}

const stamp = { schemaVersion: 1, demoOnly: true, source: 'synthetic-demo' }
const pick = (record, names) => Object.fromEntries(names.map(name => [name, record[name]]))

function buildCohortDetail (cohort, { courses, catalog }) {
  const program = cohort.programId === null ? null : catalog.learningPrograms.find(item => item.id === cohort.programId)
  return {
    ...stamp,
    entityType: 'cohort',
    cohort,
    program: program ? { id: program.id, title: program.title } : null,
    courses: cohort.courseIds.map(id => ({
      ...pick(courses.get(id), ['id', 'catalogCourseId', 'title', 'shortDescription', 'duration', 'difficultyLevel', 'skills'])
    }))
  }
}

function buildCourseDetail (course, { cohorts, catalog }) {
  const titles = new Map(catalog.courses.map(item => [item.id, item.title]))
  return {
    ...stamp,
    entityType: 'course',
    course,
    prerequisites: course.prerequisites.map(id => ({ catalogCourseId: id, title: titles.get(id) })),
    cohorts: course.associatedCohortIds.map(id => pick(cohorts.get(id), ['id', 'title', 'shortDescription', 'status', 'startDate']))
  }
}

function failure (statusCode, code, message) {
  if (statusCode >= 500) console.error(`[mock-detail-pages] ${code}`)
  return { statusCode, body: { error: message } }
}

function lookup (kind, id, dependencies) {
  if (typeof id !== 'string' || !ID.test(id)) return failure(400, 'id:invalid', `Invalid ${kind} ID. Use a six-digit route ID.`)
  let data
  try {
    data = loadDetailData(dependencies)
  } catch (error) {
    if (error instanceof DetailDataError) return failure(error.statusCode, error.code, 'Synthetic detail data is unavailable.')
    return failure(500, 'details:failed', 'Synthetic detail data is unavailable.')
  }
  const record = (kind === 'cohort' ? data.cohorts : data.courses).get(id)
  if (!record) return failure(404, 'id:unknown', `Unknown synthetic ${kind} ID.`)
  return { statusCode: 200, body: kind === 'cohort' ? buildCohortDetail(record, data) : buildCourseDetail(record, data) }
}

/** @returns {{statusCode: number, body: object}} Synthetic cohort detail with its ordered course summaries. */
const getMockCohortDetail = (id, dependencies) => lookup('cohort', id, dependencies)
/** @returns {{statusCode: number, body: object}} Synthetic course detail with its related cohort summaries. */
const getMockCourseDetail = (id, dependencies) => lookup('course', id, dependencies)

module.exports = { getMockCohortDetail, getMockCourseDetail, loadDetailData, DetailDataError }
