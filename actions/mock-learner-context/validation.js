/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const assert = require('node:assert/strict')

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value)

function validateFixtures (learnerData, activityData) {
  for (const [data, collection] of [[learnerData, 'learners'], [activityData, 'enrollments']]) {
    assert.ok(isRecord(data), `${collection} synthetic fixture must be an object`)
    assert.equal(data.schemaVersion, 1, 'Unsupported synthetic fixture schemaVersion')
    assert.equal(data.demoOnly, true, 'Fixtures must be demo-only')
    assert.equal(data.source, 'synthetic-demo', 'Fixtures must have a synthetic source')
    assert.ok(Array.isArray(data[collection]), `${collection} must be an array`)
  }

  const hasText = value => typeof value === 'string' && value.trim().length > 0
  const learnerIds = new Set()
  for (const learner of learnerData.learners) {
    assert.ok(isRecord(learner), 'Each demo learner profile must be an object')
    assert.ok(typeof learner.id === 'string', 'Invalid demo learner ID')
    assert.match(learner.id, /^DEMO_USER_(?:[0-9]{3}|01[1-4]_1)$/, 'Invalid demo learner ID')
    assert.ok(!learnerIds.has(learner.id), `Duplicate demo learner ID: ${learner.id}`)
    learnerIds.add(learner.id)
    assert.ok(hasText(learner.personaId) && hasText(learner.jobRole), 'Missing persona or job role')
    assert.ok(Array.isArray(learner.interests) && learner.interests.every(hasText), 'Invalid interests')
    if (learner.skills !== undefined) {
      assert.ok(Array.isArray(learner.skills) && learner.skills.every(hasText), 'Invalid simulated skills')
    }
  }

  const states = new Set(['ENROLLED', 'STARTED', 'COMPLETED'])
  const enrollmentKeys = new Set()
  for (const enrollment of activityData.enrollments) {
    assert.ok(isRecord(enrollment), 'Each learner activity record must be an object')
    const { learnerId, loId, state, progressPercent } = enrollment
    assert.ok(learnerIds.has(learnerId), `Activity references an unknown demo learner: ${learnerId}`)
    assert.ok(typeof loId === 'string', 'Invalid learning-object ID prefix')
    assert.match(loId, /^(course|learningProgram):[A-Za-z0-9_-]+$/, 'Invalid learning-object ID prefix')
    const key = `${learnerId}/${loId}`
    assert.ok(!enrollmentKeys.has(key), `Duplicate learner/learning-object activity: ${key}`)
    enrollmentKeys.add(key)
    assert.ok(states.has(state), `Unsupported enrollment state for ${loId}`)
    assert.ok(Number.isFinite(progressPercent) && progressPercent >= 0 && progressPercent <= 100,
      `Progress must be a finite number between 0 and 100 for ${loId}`)
    if (state === 'ENROLLED') assert.equal(progressPercent, 0, 'ENROLLED progress must be 0')
    if (state === 'STARTED') assert.ok(progressPercent > 0 && progressPercent < 100, 'STARTED progress must be partial')
    if (state === 'COMPLETED') assert.equal(progressPercent, 100, 'COMPLETED progress must be 100')
  }
}

function validateCatalogReferences (catalog, activityData) {
  assert.ok(isRecord(catalog) && Array.isArray(catalog.courses) && Array.isArray(catalog.learningPrograms),
    'The local course catalog is invalid; supply courses and learningPrograms arrays')
  assert.ok(isRecord(activityData) && Array.isArray(activityData.enrollments), 'enrollments must be an array')

  const byId = new Map()
  for (const [collection, type, typeLabel] of [
    ['courses', 'course', 'Course'],
    ['learningPrograms', 'learningProgram', 'Learning program']
  ]) {
    for (const item of catalog[collection]) {
      assert.ok(isRecord(item) && typeof item.id === 'string' && item.id.trim() &&
        typeof item.title === 'string' && item.title.trim() && typeof item.description === 'string',
      `The catalog contains an invalid learning item in ${collection}; require id, title and description strings`)
      assert.equal(item.typeLabel, typeLabel,
        `The catalog contains an invalid learning item: ${item.id} typeLabel must be ${typeLabel}`)
      assert.ok(!byId.has(item.id),
        `The catalog contains an invalid learning item: ambiguous duplicate ID ${item.id}`)
      assert.ok(!/https?:\/\/|cp_oauth_jwt|bearer\s|access_token/i.test(`${item.id} ${item.title} ${item.description}`),
        `The catalog contains an invalid learning item: ${item.id} has a URL or possible credential`)
      byId.set(item.id, { item, type })
    }
  }
  assert.ok(byId.size > 0, 'The local course catalog contains no usable learning items')

  // Check prefixes after uniqueness so ambiguous IDs cannot masquerade as type mismatches.
  for (const [id, { type }] of byId) {
    assert.ok(id.startsWith(`${type}:`), `Catalog collection and ID prefix disagree for ${id}; expected ${type}:`)
  }
  for (const enrollment of activityData.enrollments) {
    assert.ok(isRecord(enrollment), 'Each learner activity record must be an object')
    const match = byId.get(enrollment.loId)
    assert.ok(match, `Activity learning-object ID must resolve to exactly one catalog item: ${enrollment.loId} was not found`)
    assert.ok(enrollment.type === undefined || enrollment.type === match.type,
      `Activity learning-object type disagrees with the catalog for ${enrollment.loId}; expected ${match.type}`)
  }
  return byId
}

module.exports = { validateFixtures, validateCatalogReferences }
