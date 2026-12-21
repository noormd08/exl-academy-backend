/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const { randomBytes } = require('node:crypto')

const MAX_DISCOVERY = 36
const MAX_STARTED = 20
const token = () => `ref:${randomBytes(16).toString('hex')}`

/**
 * Candidates are bounded independently of the legacy final-three recommendation ranking.
 * The opaque references are request-local, so a response cannot be replayed for another learner.
 */
function buildCandidates (profile, context) {
  const active = new Set(context.activity.enrollments.map(item => item.loId))
  const syntheticCourse = item => item.id.startsWith('course:demo-v2-')
  const terms = [...profile.interests, ...profile.learningInterests,
    ...profile.productPreferences.map(item => item.product)]
    .flatMap(value => value.toLowerCase().split(/[^a-z0-9]+/))
    .filter(value => value.length >= 4)
  const scores = item => {
    const text = [item.title, item.description, item.category, ...(item.skills ?? [])].join(' ').toLowerCase()
    return new Set(terms.filter(term => text.includes(term))).size
  }
  const candidates = context.catalog.courses.filter(item => syntheticCourse(item) && !active.has(item.id))
    .map(item => ({ item, score: scores(item) }))
    .sort((a, b) => b.score - a.score || a.item.id.localeCompare(b.item.id))
  // Half of the budget is relevance-oriented; the remainder samples the catalog in source order.
  const selected = candidates.slice(0, MAX_DISCOVERY / 2)
  const seen = new Set(selected.map(({ item }) => item.id))
  for (const item of context.catalog.courses) {
    if (selected.length >= MAX_DISCOVERY) break
    if (syntheticCourse(item) && !active.has(item.id) && !seen.has(item.id)) {
      selected.push({ item })
      seen.add(item.id)
    }
  }
  const started = context.activity.enrollments.filter(item => item.type === 'course' && item.state === 'STARTED')
  if (started.length > MAX_STARTED) throw new Error('Too many started courses for the AI-content pilot.')
  if (started.some(item => !syntheticCourse(item.catalogItem))) {
    throw new Error('AI-content mode accepts only explicitly synthetic started courses.')
  }
  const evidence = []
  for (const [field, values] of [
    ['interest', profile.interests],
    ['learning-interest', profile.learningInterests],
    ['industry-interest', profile.industryInterests],
    ['product-preference', profile.productPreferences.map(item => item.product)]
  ]) {
    values.forEach(value => evidence.push({ ref: token(), kind: `profile:${field}`, text: value }))
  }
  const project = (item, purpose) => {
    const ref = token()
    const catalogEvidence = { ref: token(), kind: 'catalog', text: item.title }
    evidence.push(catalogEvidence)
    return {
      ref, loId: item.id, purpose, evidenceRef: catalogEvidence.ref,
      title: item.title, description: item.description.slice(0, 500),
      ...(item.deliveryFormat ? { deliveryFormat: item.deliveryFormat } : {}),
      ...(item.category ? { category: item.category } : {}),
      ...(Array.isArray(item.skills) ? { skills: item.skills.slice(0, 8) } : {})
    }
  }
  return {
    discovery: selected.map(({ item }) => project(item, 'discovery')),
    started: started.map(({ catalogItem, state, progressPercent }) => ({
      ...project(catalogItem, 'started'), state, progressPercent
    })),
    evidence
  }
}

module.exports = { buildCandidates, MAX_DISCOVERY, MAX_STARTED }
