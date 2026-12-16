/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const assert = require('node:assert/strict')

const ROLES = Object.freeze({
  'business user': 'business-user',
  developer: 'developer',
  administrator: 'administrator',
  'business leader': 'business-leader'
})
const LEVELS = new Set(['Beginner', 'Intermediate', 'Experienced'])

function strings (value, label) {
  if (value === undefined) return []
  assert.ok(Array.isArray(value) && value.length <= 20, `${label} must be a bounded list`)
  return value.map(item => {
    assert.ok(typeof item === 'string' && item.trim() && item.length <= 120, `${label} contains invalid text`)
    return item.trim()
  })
}

/**
 * Normalizes the demonstrated subset of the synthetic profile contract.
 * Product preferences are mock-only and do not establish the live API schema.
 */
function normalizeMockProfile (response) {
  assert.ok(response && typeof response === 'object' && !Array.isArray(response) &&
    response.status === 200 && response.error === null &&
    response.links && typeof response.links === 'object' &&
    response.data && typeof response.data === 'object' && !Array.isArray(response.data),
  'A successful synthetic profile envelope is required')
  const data = response.data
  const roleValues = strings(data.role, 'role')
  const supported = [...new Set(roleValues.map(role => role.toLowerCase())
    .filter(role => Object.hasOwn(ROLES, role)).map(role => ROLES[role]))]
  const roleStatus = supported.length === 1 ? 'resolved' : supported.length ? 'ambiguous' : 'missing'
  const productPreferences = data.productPreferences === undefined ? [] : data.productPreferences
  assert.ok(Array.isArray(productPreferences) && productPreferences.length <= 20, 'Invalid mock product preferences')
  const products = productPreferences.map(preference => {
    assert.ok(preference && typeof preference === 'object' && !Array.isArray(preference) &&
      Object.keys(preference).length === 2 && Object.hasOwn(preference, 'product') &&
      Object.hasOwn(preference, 'experienceLevel'), 'Invalid mock product preference')
    const [product] = strings([preference.product], 'product')
    assert.ok(LEVELS.has(preference.experienceLevel), 'Invalid mock product experience level')
    return { product, experienceLevel: preference.experienceLevel }
  })
  assert.equal(new Set(products.map(item => item.product.toLowerCase())).size, products.length,
    'Duplicate mock product preferences')
  return {
    role: roleStatus === 'resolved' ? supported[0] : 'business-user',
    roleStatus,
    interests: strings(data.interests, 'interests'),
    industryInterests: strings(data.industryInterests, 'industryInterests'),
    learningInterests: strings(data.learningInterests, 'learningInterests'),
    entitlements: strings(data.entitlements, 'entitlements'),
    level: strings(data.level, 'level'),
    skills: strings(data.skills, 'skills'),
    productPreferences: products
  }
}

module.exports = { normalizeMockProfile }
