/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const { isDeepStrictEqual } = require('node:util')
const { projectLearnerCurriculum } = require('../mock-curriculum/service')
const { check } = require('../shared/learning-blocks')
const { validateCourseOutlineData } = require('../shared/course-outline')

function sourceProjection (learnerContext, blockSources) {
  const sources = require('./learning-handlers').validateBlockSources(blockSources, learnerContext)
  if (!sources?.curriculum) return null
  return projectLearnerCurriculum({ learnerContext, ...sources.curriculum })
}

/** Valid source outcomes render truthful internal previews; absence of an injected source is a blocked omission. */
function buildCourseOutlineData ({ learnerContext, blockSources } = {}) {
  const data = sourceProjection(learnerContext, blockSources)
  if (data === null) return { status: 'blocked', reason: 'curriculum_source_unavailable', data: null }
  validateCourseOutlineData(data)
  return { status: 'ready', data: structuredClone(data) }
}

function validateCourseOutlineResult (result, context, blockSources) {
  const expected = sourceProjection(context, blockSources)
  if (expected === null) {
    check(result.status === 'blocked' && result.reason === 'curriculum_source_unavailable' && result.data === null,
      'An absent curriculum source must remain an explicit blocked omission.')
    return
  }
  check(result.status === 'ready', 'Valid outline outcomes must preserve their internal preview representation.')
  validateCourseOutlineData(result.data)
  check(isDeepStrictEqual(structuredClone(result.data), structuredClone(expected)),
    'Outline output contradicts the exact selected Phase 27 projection.')
}

module.exports = { buildCourseOutlineData, validateCourseOutlineResult }
