const { readFileSync } = require('node:fs')
const path = require('node:path')
const { fields, check, array, text, validateHeroCohort } = require('../shared/learning-blocks')
const { DetailDataError } = require('../mock-detail-pages/api')

function validateCohortProgress (fixture, learners, details) {
  fields(fixture, ['schemaVersion', 'demoOnly', 'source', 'notice', 'learners'])
  check(fixture.schemaVersion === 1 && fixture.demoOnly === true && fixture.source === 'synthetic-demo',
    'Cohort progress must be explicitly synthetic.')
  text(fixture.notice)
  array(fixture.learners)
  const known = new Set(learners.map(learner => learner.id))
  const results = new Map()
  for (const record of fixture.learners) {
    fields(record, ['learnerId', 'cohortId', 'status', 'progressPercent', 'weekProgress'])
    check(known.has(record.learnerId) && !results.has(record.learnerId), 'Unknown or duplicate cohort learner.')
    const cohort = details.cohorts.get(record.cohortId)
    check(cohort && cohort.duration.unit === 'weeks' && cohort.duration.value === record.weekProgress?.length,
      'Cohort progress must resolve to an existing cohort and its exact week count.')
    const result = validateHeroCohort({
      learnerId: record.learnerId, id: record.cohortId, title: cohort.title,
      status: record.status, progressPercent: record.progressPercent,
      weekProgress: structuredClone(record.weekProgress), source: 'synthetic-demo'
    })
    check(cohort.status !== 'UPCOMING' || result.status === 'NOT_STARTED', 'An upcoming cohort cannot already have progress.')
    results.set(record.learnerId, result)
  }
  check(results.size === known.size, 'Every demo learner needs an explicit cohort snapshot.')
  return results
}

function loadCohortProgress (details, { readFile = readFileSync } = {}) {
  const read = name => {
    let raw
    try {
      raw = readFile(path.join(__dirname, '../../mocks', name), 'utf8')
    } catch {
      throw new DetailDataError(503, 'cohort-progress:unavailable', 'Synthetic cohort progress could not be loaded.')
    }
    try {
      return JSON.parse(raw)
    } catch {
      throw new DetailDataError(500, 'cohort-progress:invalid-json', 'Synthetic cohort progress must contain valid JSON.')
    }
  }
  return validateCohortProgress(read('learner-cohort-progress.mock.json'), read('learners.mock.json').learners, details)
}

module.exports = { loadCohortProgress, validateCohortProgress }
