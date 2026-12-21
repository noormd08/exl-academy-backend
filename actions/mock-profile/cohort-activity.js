const fixture = require('../../mocks/role-cohort-activity.mock.json')
const { check, fields, array } = require('../shared/learning-blocks')

const ACTIVITY_FIELDS = ['enrolledCohortIds', 'startedCohortIds', 'completedCohortIds']

function eligibleCohortIds (learnerId, details, inventory = fixture) {
  fields(inventory, ['schemaVersion', 'demoOnly', 'source', 'learners'])
  check(inventory.schemaVersion === 1 && inventory.demoOnly === true &&
    inventory.source === 'synthetic-cohort-activity', 'Invalid synthetic cohort activity source.')
  array(inventory.learners)
  const learners = new Set()
  for (const record of inventory.learners) {
    fields(record, ['learnerId', ...ACTIVITY_FIELDS, 'inventoryComplete'])
    check(typeof record.learnerId === 'string' && /^DEMO_USER_01[1-4]$/.test(record.learnerId) &&
      !learners.has(record.learnerId) && typeof record.inventoryComplete === 'boolean',
    'Invalid or duplicate cohort activity learner.')
    learners.add(record.learnerId)
    const ids = new Set()
    for (const field of ACTIVITY_FIELDS) {
      const values = record[field]
      check(Array.isArray(values) || (!record.inventoryComplete && values === null),
        'Complete cohort activity requires explicit lists.')
      for (const id of values ?? []) {
        check(typeof id === 'string' && /^\d{6}$/.test(id) && details.cohorts.has(id) && !ids.has(id),
          'Invalid, unknown or duplicate cohort activity reference.')
        ids.add(id)
      }
    }
  }
  const record = inventory.learners.find(item => item.learnerId === learnerId)
  if (!record?.inventoryComplete) return new Set()
  const excluded = new Set(ACTIVITY_FIELDS.flatMap(field => record[field]))
  return new Set([...details.cohorts.values()]
    .filter(cohort => ['UPCOMING', 'IN_PROGRESS'].includes(cohort.status) && !excluded.has(cohort.id))
    .map(cohort => cohort.id))
}

module.exports = { eligibleCohortIds }
