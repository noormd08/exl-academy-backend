/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const ROUTES = Object.freeze({
  '/for-you': { pageType: 'my-hub' },
  '/learning-blocks': { pageType: 'learning-blocks-preview', title: 'New learning blocks' },
  '/course-outline-preview': {
    pageType: 'course-outline-preview', title: 'Course Outline - controlled synthetic preview'
  }
})
const { loadDetailData } = require('../mock-detail-pages/api')

const DETAIL_TYPES = Object.freeze({ cohort: /^\/cohort\/(\d{6})$/, course: /^\/course\/(\d{6})$/ })
const DETAIL_KEYS = ['path', 'pageType', 'entityType', 'entityId', 'detailsStatus', 'title', 'visitedAt', 'source']
const MAX_AGE = 90 * 24 * 60 * 60 * 1000
const FUTURE_SKEW = 5 * 60 * 1000

function invalid () {
  const error = new Error('Invalid page context history.')
  error.code = 'PAGE_CONTEXT_INVALID'
  error.status = 400
  return error
}

function record (value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function detailRecords () {
  try {
    return loadDetailData()
  } catch {
    throw invalid()
  }
}

function validateDetailPage (page, data) {
  const match = typeof page.path === 'string' && DETAIL_TYPES[page.pageType]
    ? page.path.match(DETAIL_TYPES[page.pageType]) : null
  if (!match || page.entityType !== page.pageType || page.entityId !== match[1] ||
    !['available', 'unavailable'].includes(page.detailsStatus)) throw invalid()
  const known = (page.pageType === 'cohort' ? data.cohorts : data.courses).get(page.entityId)
  if (!known || (page.title !== undefined && page.title !== known.title)) throw invalid()
}

function validatePageContextHistory (history, now = Date.now()) {
  if (!record(history) || Object.keys(history).length !== 2 ||
    history.schemaVersion !== 1 || !Array.isArray(history.pages) || history.pages.length > 5) throw invalid()
  let data
  const pages = history.pages.map(page => {
    if (!record(page) || Object.keys(page).some(key => !DETAIL_KEYS.includes(key))) throw invalid()
    if (page.entityId !== undefined || Object.hasOwn(DETAIL_TYPES, page.pageType)) {
      data = data || detailRecords()
      validateDetailPage(page, data)
      const time = Date.parse(page.visitedAt)
      if (page.source !== 'browser-observed' || typeof page.visitedAt !== 'string' || !Number.isFinite(time) ||
        new Date(time).toISOString() !== page.visitedAt || time < now - MAX_AGE || time > now + FUTURE_SKEW) throw invalid()
      return {
        path: page.path,
        pageType: page.pageType,
        entityType: page.entityType,
        entityId: page.entityId,
        detailsStatus: page.detailsStatus,
        ...(page.title === undefined ? {} : { title: page.title }),
        visitedAt: page.visitedAt,
        source: 'browser-observed'
      }
    }
    if (page.entityType !== undefined || page.entityId !== undefined || page.detailsStatus !== undefined) throw invalid()
    const route = Object.hasOwn(ROUTES, page.path) ? ROUTES[page.path] : undefined
    if (!route || route.pageType !== page.pageType || page.source !== 'browser-observed' ||
      (page.title !== undefined && page.title !== route.title) || typeof page.visitedAt !== 'string') throw invalid()
    const time = Date.parse(page.visitedAt)
    if (!Number.isFinite(time) || new Date(time).toISOString() !== page.visitedAt ||
      time < now - MAX_AGE || time > now + FUTURE_SKEW) throw invalid()
    return {
      path: page.path,
      pageType: page.pageType,
      ...(page.title === undefined ? {} : { title: page.title }),
      visitedAt: page.visitedAt,
      source: 'browser-observed'
    }
  })
  return { schemaVersion: 1, pages }
}

// Detail metadata comes from the server's own synthetic fixtures, never from client-supplied text.
function projectDetail (page, data) {
  const base = { pageType: page.pageType, entityType: page.entityType, entityId: page.entityId, detailsStatus: page.detailsStatus }
  if (page.detailsStatus !== 'available') return { ...base, visitedAt: page.visitedAt, source: page.source }
  if (page.entityType === 'cohort') {
    const cohort = data.cohorts.get(page.entityId)
    return {
      ...base,
      title: cohort.title,
      summary: cohort.shortDescription,
      topics: cohort.topics,
      learningObjectives: cohort.learningObjectives,
      courseIds: cohort.courseIds,
      ...(cohort.programId === null ? {} : { programId: cohort.programId }),
      visitedAt: page.visitedAt,
      source: page.source,
      detailSource: 'synthetic-demo'
    }
  }
  const course = data.courses.get(page.entityId)
  return {
    ...base,
    title: course.title,
    summary: course.shortDescription,
    topics: course.topics,
    learningObjectives: course.learningObjectives,
    catalogCourseId: course.catalogCourseId,
    skills: course.skills,
    cohortIds: course.associatedCohortIds,
    visitedAt: page.visitedAt,
    source: page.source,
    detailSource: 'synthetic-demo'
  }
}

function projectRecentPages (history) {
  let data
  return history.pages.map(page => {
    if (page.entityId !== undefined) {
      data = data || detailRecords()
      return projectDetail(page, data)
    }
    const { pageType, title, visitedAt, source } = page
    return { pageType, ...(title === undefined ? {} : { title }), visitedAt, source }
  })
}

module.exports = { validatePageContextHistory, projectRecentPages }
