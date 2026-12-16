/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const { projectRecentPages } = require('./page-context')
const { loadDetailData } = require('../mock-detail-pages/api')

/*
 * Deterministic, backend-owned ranking of recommended-learning content. No model call, no I/O beyond the fixtures.
 *
 * Inputs: validated pageContextHistory (re-projected from trusted fixtures), the learner context and its catalog.
 * Visits are interest signals only: they never create enrollment, progress, completion or skills.
 *
 * score = PROFILE_WEIGHT * profile + HISTORY_WEIGHT * min(1, history)
 *   profile: share of the learner's declared interests that match the candidate (whole-word, case-insensitive).
 *   history: strongest single signal plus a quarter of the remaining signals (relation * recency * repetition for each
 *   distinct visited entity), capped at 1, so direct evidence outranks accumulated indirect evidence.
 * One of the MAX_RECOMMENDATIONS slots is reserved for the best history-related candidate when none ranks high enough.
 * HISTORY_WEIGHT is 0.75 of PROFILE_WEIGHT: a directly visited item (history 1) can outrank an item matching half of the
 * learner's interests, but browsing can never outweigh a full profile match, so history stays a bounded secondary signal.
 */
const PROFILE_WEIGHT = 1
const HISTORY_WEIGHT = 0.75
const MAX_RECOMMENDATIONS = 3
const SOURCE = 'history-interest-ranking'

// Strength of the relation between a visited page and a candidate; direct visits are the strongest evidence.
const RELATION = Object.freeze({ visitedCourse: 1, cohortCourse: 0.6, cohortProgram: 0.5, programSibling: 0.25, skillOverlap: 0.15 })
// Newest distinct visited entity has weight 1; each older one halves it. Rank-based, so it never depends on the wall clock.
const recencyWeight = rank => 0.5 ** rank
// Repeat visits reinforce interest by 25% each, up to +50%.
const repetitionWeight = count => 1 + Math.min(0.5, 0.25 * (count - 1))

const round = value => Math.round(value * 1e6) / 1e6
const words = value => String(value).toLowerCase()
const matches = (text, term) => new RegExp(`(^|[^a-z0-9])${term.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(text)

/** Distinct visited detail entities, newest first, with repeat counts. My Hub and preview visits carry no learning topic. */
function distinctVisits (pages) {
  const entities = new Map()
  for (const page of pages) {
    if (page.entityId === undefined || page.detailsStatus !== 'available') continue
    const key = `${page.entityType}:${page.entityId}`
    const previous = entities.get(key)
    entities.set(key, {
      page,
      count: (previous?.count ?? 0) + 1,
      visitedAt: previous && previous.visitedAt > page.visitedAt ? previous.visitedAt : page.visitedAt
    })
  }
  return [...entities.values()].sort((a, b) => (a.visitedAt < b.visitedAt ? 1 : a.visitedAt > b.visitedAt ? -1 : 0) ||
    (a.page.entityId < b.page.entityId ? -1 : 1))
}

/**
 * Trusted interest projection: catalog-resolved relations only. Unresolvable ids are dropped, never guessed.
 * @returns {{courses: Map<string, {max: number, sum: number, relations: Set<string>}>, programs: Map<string, {max: number, sum: number, relations: Set<string>}>, visitedEntities: number}}
 */
function projectHistoryInterests ({ history, learnerContext }, { detail = loadDetailData() } = {}) {
  const courses = new Map(learnerContext.catalog.courses.map(item => [item.id, item]))
  const programs = new Map(learnerContext.catalog.learningPrograms.map(item => [item.id, item]))
  const interests = { courses: new Map(), programs: new Map(), visitedEntities: 0 }
  const add = (map, id, value, relation) => {
    const entry = map.get(id) ?? { max: 0, sum: 0, relations: new Set() }
    entry.max = Math.max(entry.max, value)
    entry.sum += value
    entry.relations.add(relation)
    map.set(id, entry)
  }
  const visits = distinctVisits(projectRecentPages(history))
  interests.visitedEntities = visits.length
  visits.forEach(({ page, count }, rank) => {
    const weight = recencyWeight(rank) * repetitionWeight(count)
    const visited = []
    if (page.entityType === 'course') {
      if (courses.has(page.catalogCourseId)) {
        add(interests.courses, page.catalogCourseId, RELATION.visitedCourse * weight, 'visited-course')
        visited.push(page.catalogCourseId)
      }
    } else {
      for (const detailId of page.courseIds ?? []) {
        const catalogId = detail.courses.get(detailId)?.catalogCourseId
        if (courses.has(catalogId)) {
          add(interests.courses, catalogId, RELATION.cohortCourse * weight, 'cohort-course')
          visited.push(catalogId)
        }
      }
      if (programs.has(page.programId)) add(interests.programs, page.programId, RELATION.cohortProgram * weight, 'cohort-program')
    }
    for (const catalogId of visited) {
      for (const program of programs.values()) {
        if (!Array.isArray(program.courseIds) || !program.courseIds.includes(catalogId)) continue
        for (const sibling of program.courseIds) {
          if (sibling !== catalogId && courses.has(sibling)) add(interests.courses, sibling, RELATION.programSibling * weight, 'program-sibling')
        }
      }
      const base = new Set(courses.get(catalogId).skills ?? [])
      for (const candidate of courses.values()) {
        if (candidate.id === catalogId || !Array.isArray(candidate.skills) || !base.size) continue
        const shared = candidate.skills.filter(skill => base.has(skill)).length
        const union = new Set([...base, ...candidate.skills]).size
        if (shared > 0) add(interests.courses, candidate.id, RELATION.skillOverlap * (shared / union) * weight, 'skill-overlap')
      }
    }
  })
  return interests
}

function profileScore (learnerContext, item) {
  const interests = learnerContext.learner.interests ?? []
  if (!interests.length) return 0
  const text = words([item.title, item.subcategory, ...(item.skills ?? [])].filter(Boolean).join(' | '))
  return interests.filter(term => matches(text, term)).length / interests.length
}

const REASONS = Object.freeze({
  'visited-course': 'Matches a course page you viewed recently.',
  'cohort-course': 'Included in a cohort you viewed recently.',
  'cohort-program': 'Linked to a cohort you viewed recently.',
  'program-sibling': 'Part of the same program as content you viewed recently.',
  'skill-overlap': 'Shares skills with content you viewed recently.'
})
const REASON_ORDER = ['visited-course', 'cohort-course', 'cohort-program', 'program-sibling', 'skill-overlap']

/**
 * Returns trusted recommended-learning sources, or undefined when history gives no usable signal.
 * Items already in the learner's activity are excluded: recommendations never restate Continue Learning or progress.
 */
function buildHistoryRecommendations ({ history, learnerContext }, dependencies) {
  if (!history || !history.pages.length) return undefined
  const interests = projectHistoryInterests({ history, learnerContext }, dependencies)
  const active = new Set(learnerContext.activity.enrollments.map(item => item.loId))
  const candidates = []
  const consider = (kind, item, entry) => {
    if (active.has(item.id)) return
    const interest = entry === undefined ? 0 : Math.min(1, entry.max + 0.25 * (entry.sum - entry.max))
    const profile = profileScore(learnerContext, item)
    const score = round(PROFILE_WEIGHT * profile + HISTORY_WEIGHT * interest)
    if (score > 0) candidates.push({ kind, id: item.id, score, history: interest, relations: entry?.relations ?? new Set() })
  }
  learnerContext.catalog.courses.forEach(item => consider('course', item, interests.courses.get(item.id)))
  learnerContext.catalog.learningPrograms.forEach(item => consider('learningProgram', item, interests.programs.get(item.id)))
  if (!candidates.some(item => item.history > 0)) return undefined
  const ranked = candidates.sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const picked = ranked.slice(0, MAX_RECOMMENDATIONS)
  // One slot is reserved for the best history-related candidate so browsing stays visible for strongly profiled
  // learners, while the profile still holds the other slots.
  if (!picked.some(item => item.history > 0)) picked[picked.length - 1] = ranked.find(item => item.history > 0)
  return {
    schemaVersion: 1,
    demoOnly: true,
    source: SOURCE,
    learnerId: learnerContext.learner.id,
    recommendations: picked.map(item => {
      const relation = REASON_ORDER.find(name => item.relations.has(name))
      return { kind: item.kind, loId: item.id, ...(relation === undefined ? {} : { reason: REASONS[relation] }) }
    })
  }
}

function buildProfileRecommendations ({ learnerContext }) {
  const enrolled = new Set(learnerContext.activity.enrollments.map(item => item.loId))
  const ranked = [
    ...learnerContext.catalog.courses.map(item => ({ kind: 'course', item })),
    ...learnerContext.catalog.learningPrograms.map(item => ({ kind: 'learningProgram', item }))
  ].filter(({ item }) => !enrolled.has(item.id))
    .map(({ kind, item }) => ({ kind, loId: item.id, score: profileScore(learnerContext, item) }))
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score || (a.loId < b.loId ? -1 : a.loId > b.loId ? 1 : 0))
  return {
    schemaVersion: 1, demoOnly: true, source: 'profile-interest-ranking', learnerId: learnerContext.learner.id,
    recommendations: ranked.slice(0, MAX_RECOMMENDATIONS).map(({ kind, loId }) => ({
      kind, loId, reason: 'Matches your declared learning interests.'
    }))
  }
}

module.exports = { buildHistoryRecommendations, buildProfileRecommendations, projectHistoryInterests, HISTORY_SOURCE: SOURCE, MAX_RECOMMENDATIONS }
