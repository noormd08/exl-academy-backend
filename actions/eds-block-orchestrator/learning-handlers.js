/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const assert = require('node:assert/strict')
const {
  LEARNING_FIELDS, LEARNING_BLOCKS, HEADINGS, CATEGORIES, EVIDENCE, METRICS, EMPTY_REASONS,
  HERO_ITEM_FIELDS, validatePersonalizedHeroData, validateHeroCohort,
  LearningBlockError, check, fields, array, text, reference, action, image, validateLearningData
} = require('../shared/learning-blocks')
const { deriveProgramProgress, enrollmentKey } = require('../mock-learner-activity/validation')
const { validateSuggestedCohortsData } = require('../shared/default-blocks')
const { validateLearningCollections } = require('../shared/learning-collections')

const blocked = reason => ({ status: 'blocked', reason, data: null })
const empty = block => ({ status: 'empty', reason: EMPTY_REASONS[block], data: { items: [] } })
const ready = (block, items) => ({ status: 'ready', data: { heading: HEADINGS[block], items } })

function equal (actual, expected) {
  try {
    assert.deepEqual(structuredClone(actual), structuredClone(expected))
  } catch (error) {
    if (!(error instanceof assert.AssertionError) && error?.name !== 'DataCloneError') throw error
    throw new LearningBlockError('Learning output contradicts its selected source records.')
  }
}

function catalogRecord (context, loId, kind) {
  reference(loId, kind)
  const found = [
    ...context.catalog.courses.map(item => ({ kind: 'course', item })),
    ...context.catalog.learningPrograms.map(item => ({ kind: 'learningProgram', item }))
  ].filter(record => record.item.id === loId)
  check(found.length === 1 && (!kind || found[0].kind === kind), 'Learning reference must resolve exactly once with the correct kind.')
  return found[0]
}

function joinedItem (context, block, selection) {
  const { kind, item } = catalogRecord(context, selection.loId, selection.kind)
  const result = { loId: item.id, title: item.title }
  if (LEARNING_FIELDS[block].includes('kind')) result.kind = kind
  for (const field of ['description', 'category', 'difficulty', 'durationMinutes', 'deliveryFormat', 'skills']) {
    if (LEARNING_FIELDS[block].includes(field) && Object.hasOwn(item, field)) result[field] = structuredClone(item[field])
  }
  for (const field of ['image', 'action', 'secondaryAction', 'reason']) {
    if (Object.hasOwn(selection, field)) result[field] = structuredClone(selection[field])
  }
  return result
}

function selection (value, feature = false) {
  fields(value, ['kind', 'loId'], feature ? ['image', 'action', 'secondaryAction'] : ['image', 'action', 'reason'])
  check(['course', 'learningProgram'].includes(value.kind), 'Selection kind is invalid.')
  reference(value.loId, value.kind)
  if (Object.hasOwn(value, 'reason')) text(value.reason)
  if (Object.hasOwn(value, 'image')) image(value.image)
  for (const field of ['action', 'secondaryAction']) if (Object.hasOwn(value, field)) action(value[field])
}

/** Trusted server-side inputs only. Provenance identifies the source, not a public authorization mechanism. */
function validateBlockSources (value, context) {
  if (value === undefined) return null
  fields(value, ['schemaVersion', 'demoOnly', 'source', 'learnerId'], ['feature', 'recommendations', 'learningProgramId', 'curriculum', 'suggestedCohorts', 'heroCohort', 'learningCollections'])
  check(value.schemaVersion === 1 && value.demoOnly === true &&
    ['approved-selection', 'controlled-integration-test', 'history-interest-ranking', 'profile-interest-ranking',
      'ai-content-selection'].includes(value.source) &&
    value.learnerId === context.learner.id, 'Selections must identify the selected synthetic learner and explicit source.')
  if (Object.hasOwn(value, 'feature') && value.feature !== null) selection(value.feature, true)
  if (Object.hasOwn(value, 'recommendations')) {
    array(value.recommendations)
    value.recommendations.forEach(item => selection(item))
    check(new Set(value.recommendations.map(item => item.loId)).size === value.recommendations.length,
      'Explicit recommendations cannot duplicate IDs.')
  }
  if (Object.hasOwn(value, 'learningProgramId')) reference(value.learningProgramId, 'learningProgram')
  if (Object.hasOwn(value, 'suggestedCohorts')) validateSuggestedCohortsData(value.suggestedCohorts)
  if (Object.hasOwn(value, 'learningCollections')) validateLearningCollections(value.learningCollections, context, value.recommendations)
  if (Object.hasOwn(value, 'heroCohort')) {
    validateHeroCohort(value.heroCohort)
    check(value.heroCohort.learnerId === context.learner.id, 'Cohort highlights belong to another learner.')
  }
  if (Object.hasOwn(value, 'curriculum')) {
    fields(value.curriculum, ['dataset', 'learnerContexts'], ['selection'])
    array(value.curriculum.learnerContexts)
  }
  return value
}

function richEvidence (context) {
  if (context.learning === undefined) return null
  const learning = context.learning
  check(learning !== null && typeof learning === 'object' && !Array.isArray(learning) &&
    learning.schemaVersion === 2 && learning.demoOnly === true && learning.source === 'synthetic-demo',
  'Invalid Phase 15 evidence metadata.')
  for (const field of ['skills', 'assessments', 'goals', 'achievements', 'certificates', 'history', 'sessions']) {
    array(learning[field])
    check(learning[field].every(item => item !== null && typeof item === 'object' &&
      item.learnerId === context.learner.id && item.source === 'synthetic-demo'),
    'Learning evidence must belong only to the selected synthetic learner.')
    learning[field].forEach(item => text(item.id))
    check(new Set(learning[field].map(item => item.id)).size === learning[field].length,
      'Duplicate selected learning evidence IDs.')
  }
  array(learning.programs)
  check(new Set(learning.programs.map(item => item.loId)).size === learning.programs.length &&
    new Set(learning.skills.map(item => item.skillId)).size === learning.skills.length,
  'Duplicate selected program or learner-skill evidence.')
  check(learning.programs.every(program => context.activity.enrollments.some(item =>
    item.loId === program.loId && item.type === 'learningProgram')), 'Program evidence lacks selected enrollment.')
  check(learning.statistics && typeof learning.statistics === 'object' &&
    learning.sessionCoverage && typeof learning.sessionCoverage.available === 'boolean',
  'Missing Phase 15 statistics or coverage.')
  return learning
}

function metricItems (context) {
  const learning = richEvidence(context)
  const values = [
    context.summary.courses.enrolled,
    context.summary.courses.started,
    context.summary.courses.completed,
    null,
    context.summary.learningPrograms.completed,
    learning ? learning.statistics.recordedLearningHours : null,
    learning ? learning.statistics.assessedSkillCount : null
  ]
  if (learning && !learning.sessionCoverage.available) {
    check(values[5] === null, 'Unavailable recorded-session coverage cannot produce learning hours.')
  }
  return METRICS.map(([metric, label], index) => {
    const item = { metric, label, value: values[index] }
    if (metric === 'active-programs') item.supporting = 'Active-program metric unavailable in the current context.'
    if (metric === 'recorded-learning-hours') {
      item.supporting = learning?.sessionCoverage.available ? 'Seeded recorded sessions only' : 'Recorded-session coverage unavailable'
    }
    return item
  })
}

function startedItems (context) {
  return context.activity.enrollments.filter(item => item.type === 'course' && item.state === 'STARTED')
    .map(item => ({ ...joinedItem(context, 'continue-learning', { kind: 'course', loId: item.loId }),
      state: item.state, progressPercent: item.progressPercent }))
}

function pathSource (context, sources) {
  const learning = richEvidence(context)
  if (!learning) return { reason: 'program_evidence_unavailable' }
  const enrollments = context.activity.enrollments.filter(item => item.type === 'learningProgram')
  if (sources?.learningProgramId) {
    check(enrollments.some(item => item.loId === sources.learningProgramId),
      'An explicit path program must be enrolled by the selected learner.')
  }
  if (!enrollments.length) return { empty: true }
  if (!sources?.learningProgramId && enrollments.length !== 1) return { reason: 'learning_program_selection_required' }
  const enrollment = sources?.learningProgramId
    ? enrollments.find(item => item.loId === sources.learningProgramId) : enrollments[0]
  check(enrollment, 'An explicit path program must be enrolled by the selected learner.')
  return programSource(context, learning, enrollment)
}

function programSource (context, learning, enrollment) {
  const evidence = learning.programs.find(item => item.loId === enrollment.loId)
  check(evidence, 'Missing enrolled program evidence.')
  if (evidence.courseIds === null) return { reason: 'program_membership_unavailable' }
  array(evidence.courseIds)
  check(evidence.courseIds.length > 0 && new Set(evidence.courseIds).size === evidence.courseIds.length,
    'A program path requires unique explicit course membership.')
  const program = catalogRecord(context, enrollment.loId, 'learningProgram').item
  equal(evidence.courseIds, program.courseIds)
  const byId = new Map(context.activity.enrollments.map(item => [enrollmentKey(context.learner.id, item.loId), item]))
  if (evidence.courseIds.some(id => !byId.has(enrollmentKey(context.learner.id, id)))) {
    return { reason: 'program_member_activity_unavailable' }
  }
  const derived = deriveProgramProgress(evidence.courseIds, byId, context.learner.id)
  equal({ state: enrollment.state, progressPercent: enrollment.progressPercent }, derived)
  return { enrollment, program, evidence }
}

function relatedRecord (context, loId) {
  const { kind, item } = catalogRecord(context, loId)
  return { kind, loId, title: item.title }
}

function pathItems (context, source) {
  const { enrollment, program, evidence } = source
  const summary = {
    kind: 'summary', loId: enrollment.loId, title: program.title,
    state: enrollment.state, progressPercent: enrollment.progressPercent
  }
  if (Object.hasOwn(program, 'description')) summary.description = program.description
  return [summary, ...evidence.courseIds.map(loId => {
    const record = catalogRecord(context, loId, 'course').item
    const activity = context.activity.enrollments.find(item => item.loId === loId)
    const step = {
      kind: 'course', loId, title: record.title, description: record.description,
      state: activity.state, progressPercent: activity.progressPercent
    }
    if (Object.hasOwn(record, 'prerequisites')) {
      step.prerequisites = record.prerequisites.map(id => {
        catalogRecord(context, id, 'course')
        return relatedRecord(context, id)
      })
    }
    return step
  })]
}

function skillItem (context, learning, skill) {
  array(skill.evidence)
  check(skill.evidence.length > 0, 'A skill requires explicit source evidence.')
  const related = []
  for (const evidence of skill.evidence) {
    check(EVIDENCE.includes(evidence.type), 'Unknown skill evidence type.')
    if (['PROFILE_DECLARATION', 'INTEREST'].includes(evidence.type)) {
      check(evidence.refId === context.learner.id, 'Skill declaration or interest references another learner.')
    } else if (evidence.type === 'GOAL') {
      const goal = learning.goals.find(item => item.id === evidence.refId)
      check(goal && goal.targetSkillIds.includes(skill.skillId), 'Skill goal reference is invalid.')
      related.push(...goal.relatedLoIds)
    } else if (evidence.type === 'COURSE_COMPLETION') {
      const completed = context.activity.enrollments.find(item => item.loId === evidence.refId)
      check(completed && completed.type === 'course' && completed.state === 'COMPLETED' &&
        completed.progressPercent === 100, 'Skill completion evidence is invalid.')
      related.push(evidence.refId)
    } else {
      check(learning.assessments.some(item => item.id === evidence.refId && item.skillId === skill.skillId),
        'Skill assessment evidence is invalid.')
    }
  }
  const item = {
    skill: skill.label,
    evidence: [...new Set(skill.evidence.map(item => item.type))],
    related: [...new Set(related)].map(id => relatedRecord(context, id)),
    score: null, scoreScale: null, assessedAt: null, practiceLabel: null, provenance: null
  }
  for (const field of ['category', 'description']) if (Object.hasOwn(skill, field)) item[field] = skill[field]
  const proficiency = skill.proficiency
  if (proficiency !== null) {
    check(proficiency && proficiency.synthetic === true && item.evidence.includes('ASSESSMENT'),
      'Assessment-backed proficiency requires explicit synthetic assessment evidence.')
    const assessment = learning.assessments.find(record => record.id === proficiency.assessmentId &&
      record.skillId === skill.skillId)
    check(assessment && assessment.assessmentSource === 'fictional-practice-exercise',
      'The selected practice assessment is unavailable.')
    equal([proficiency.score, proficiency.scoreScale, proficiency.assessedAt, proficiency.rubricId],
      [assessment.score, assessment.scoreScale, assessment.assessedAt, assessment.rubricId])
    check(!learning.assessments.some(record => record.skillId === skill.skillId &&
      (record.assessedAt > assessment.assessedAt ||
        (record.assessedAt === assessment.assessedAt && record.id < assessment.id))),
    'Selected proficiency contradicts the Phase 15 latest-assessment rule.')
    Object.assign(item, {
      score: proficiency.score, scoreScale: proficiency.scoreScale, assessedAt: proficiency.assessedAt,
      practiceLabel: proficiency.label, provenance: 'synthetic-demo'
    })
  } else check(!item.evidence.includes('ASSESSMENT'), 'Assessment evidence cannot silently lose its selected proficiency.')
  return item
}

function categoryItems (context) {
  const counts = new Map(CATEGORIES.map(category => [category, { category, courseCount: 0, subcategories: [] }]))
  for (const course of context.catalog.courses) {
    if (course.category === undefined) continue
    check(counts.has(course.category), 'Catalog category is not in the approved taxonomy.')
    const item = counts.get(course.category)
    item.courseCount += 1
    if (course.subcategory !== undefined) {
      text(course.subcategory)
      if (!item.subcategories.includes(course.subcategory)) item.subcategories.push(course.subcategory)
    }
  }
  return [...counts.values()]
}

function awardItem (context, learning, award) {
  const { kind, item: catalog } = catalogRecord(context, award.loId)
  const completion = context.activity.enrollments.find(item => item.loId === award.loId)
  check(completion && completion.state === 'COMPLETED' && completion.progressPercent === 100 &&
    award.type === (kind === 'course' ? 'COURSE_COMPLETION' : 'PROGRAM_COMPLETION'),
  'An explicit award requires matching completed learning evidence.')
  const item = {
    title: award.title, description: award.description, type: award.type,
    loId: award.loId, relatedLearning: catalog.title, state: completion.state,
    awardedAt: award.awardedAt, provenance: award.source,
    certificateStatus: 'UNAVAILABLE'
  }
  if (completion.dateCompleted) check(award.awardedAt >= completion.dateCompleted, 'Award predates its supporting completion.')
  if (award.certificateId !== null) {
    const certificate = learning.certificates.find(record => record.id === award.certificateId)
    check(certificate && certificate.achievementId === award.id &&
      certificate.type === 'SYNTHETIC_COMPLETION_RECORD' && certificate.issuedAt >= award.awardedAt,
    'Invalid internal synthetic completion-record relationship.')
    item.certificateStatus = certificate.type
    item.certificateId = certificate.id
  }
  return item
}

function buildLearningSpotlightData ({ learnerContext, blockSources } = {}) {
  const sources = validateBlockSources(blockSources, learnerContext)
  if (!sources || !Object.hasOwn(sources, 'feature')) return blocked('feature_selection_unavailable')
  if (sources.feature === null) return empty('learning-spotlight')
  return ready('learning-spotlight', [joinedItem(learnerContext, 'learning-spotlight', sources.feature)])
}

function buildLearningStatsData ({ learnerContext } = {}) {
  return ready('learning-stats', metricItems(learnerContext))
}

function buildContinueLearningData ({ learnerContext } = {}) {
  const items = startedItems(learnerContext)
  return items.length ? ready('continue-learning', items) : empty('continue-learning')
}

function buildRecommendedLearningData ({ learnerContext, blockSources } = {}) {
  const sources = validateBlockSources(blockSources, learnerContext)
  if (!sources || !Object.hasOwn(sources, 'recommendations')) return blocked('recommendation_selection_unavailable')
  if (!sources.recommendations.length) return empty('recommended-learning')
  return ready('recommended-learning', sources.recommendations.map(item => joinedItem(learnerContext, 'recommended-learning', item)))
}

function buildLearningPathData ({ learnerContext, blockSources } = {}) {
  const sources = validateBlockSources(blockSources, learnerContext)
  const source = pathSource(learnerContext, sources)
  if (source.reason) return blocked(source.reason)
  if (source.empty) return empty('learning-path')
  return ready('learning-path', pathItems(learnerContext, source))
}

function buildSkillsDevelopmentData ({ learnerContext } = {}) {
  const learning = richEvidence(learnerContext)
  if (!learning) return blocked('skill_evidence_unavailable')
  return learning.skills.length
    ? ready('skills-development', learning.skills.map(item => skillItem(learnerContext, learning, item)))
    : empty('skills-development')
}

function buildExploreCategoriesData ({ learnerContext } = {}) {
  return ready('explore-categories', categoryItems(learnerContext))
}

function buildAchievementsData ({ learnerContext } = {}) {
  const learning = richEvidence(learnerContext)
  if (!learning) return blocked('achievement_evidence_unavailable')
  return learning.achievements.length
    ? ready('achievements', learning.achievements.map(item => awardItem(learnerContext, learning, item)))
    : empty('achievements')
}

function resolvePersonalizedHeroData (context, blockSources) {
  const cohort = validateBlockSources(blockSources, context)?.heroCohort
  const learning = richEvidence(context)
  const keepFields = value => Object.fromEntries(Object.entries(value).filter(([field]) => HERO_ITEM_FIELDS.includes(field)))
  const items = startedItems(context).map(item => ({ id: item.loId, kind: 'course', ...keepFields(item) }))
  let unavailable = !learning
  for (const enrollment of context.activity.enrollments.filter(item =>
    item.type === 'learningProgram' && ['ENROLLED', 'STARTED'].includes(item.state))) {
    if (!learning) continue
    const source = programSource(context, learning, enrollment)
    if (source.reason) {
      unavailable = true
      continue
    }
    const item = joinedItem(context, 'learning-spotlight', { kind: 'learningProgram', loId: enrollment.loId })
    items.push({
      id: enrollment.loId, ...keepFields(item), state: enrollment.state, progressPercent: enrollment.progressPercent
    })
  }
  if (!items.length && learning) {
    const awards = learning.achievements.map(record => ({ record, item: awardItem(context, learning, record) }))
    if (awards.length) validateLearningData('achievements', { heading: HEADINGS.achievements, items: awards.map(value => value.item) })
    awards.sort((a, b) => new Date(b.record.awardedAt).getTime() - new Date(a.record.awardedAt).getTime() ||
      (a.record.id < b.record.id ? -1 : a.record.id > b.record.id ? 1 : 0))
    items.push(...awards.map(({ record, item }) => ({
      id: record.id, kind: 'achievement', ...keepFields(item)
    })))
  }
  const status = items.length || cohort ? 'ready' : unavailable ? 'unavailable' : 'empty'
  const data = { schemaVersion: cohort ? 2 : 1, heading: `Welcome, ${context.learner.jobRole}`, status, items }
  if (cohort) data.cohort = structuredClone(cohort)
  if (status !== 'ready') data.description = status === 'empty'
    ? 'No current learning cards are available.'
    : 'Learning card evidence is unavailable in this synthetic context.'
  validatePersonalizedHeroData(data)
  return data
}

function buildPersonalizedHeroData ({ learnerContext, blockSources } = {}) {
  return { status: 'ready', data: resolvePersonalizedHeroData(learnerContext, blockSources) }
}

function validatePersonalizedHeroResult (result, context, blockSources) {
  check(result.status === 'ready', 'The mandatory Hero cannot be omitted or hidden.')
  validatePersonalizedHeroData(result.data)
  equal(result.data, resolvePersonalizedHeroData(context, blockSources))
}

/** Independent source binding uses the shared record projections, not another handler invocation. */
function validateLearningHandlerResult (block, result, context, blockSources) {
  check(LEARNING_BLOCKS.includes(block), 'Unknown learning handler.')
  if (result.status === 'blocked') return
  validateLearningData(block, result.data, result.status === 'empty')
  const sources = validateBlockSources(blockSources, context)
  if (result.status === 'empty') {
    check(result.reason === EMPTY_REASONS[block], 'Incorrect empty learning reason.')
    const learning = ['skills-development', 'achievements', 'learning-path'].includes(block) ? richEvidence(context) : null
    const knownEmpty = (block === 'learning-spotlight' && sources?.feature === null) ||
      (block === 'recommended-learning' && Array.isArray(sources?.recommendations) && !sources.recommendations.length) ||
      (block === 'continue-learning' && !startedItems(context).length) ||
      (block === 'learning-path' && learning && !context.activity.enrollments.some(item => item.type === 'learningProgram')) ||
      (block === 'skills-development' && learning?.skills.length === 0) ||
      (block === 'achievements' && learning?.achievements.length === 0)
    check(knownEmpty, 'Empty learning data contradicts available source records.')
    return
  }
  equal(result.data.heading, HEADINGS[block])
  check(!Object.hasOwn(result.data, 'description'), 'No unsupported introductory claim is supplied by the current handlers.')
  let expected
  if (block === 'learning-spotlight') {
    check(sources?.feature, 'A ready feature requires an explicit source.')
    expected = [joinedItem(context, block, sources.feature)]
  } else if (block === 'recommended-learning') {
    check(Array.isArray(sources?.recommendations), 'Ready recommendations require an explicit source.')
    expected = sources.recommendations.map(item => joinedItem(context, block, item))
  } else if (block === 'learning-stats') expected = metricItems(context)
  else if (block === 'continue-learning') expected = startedItems(context)
  else if (block === 'learning-path') {
    const source = pathSource(context, sources)
    check(source.program, 'A ready path requires complete selected program evidence.')
    expected = pathItems(context, source)
  } else if (block === 'skills-development') {
    const learning = richEvidence(context)
    check(learning, 'Skill evidence is unavailable.')
    expected = learning.skills.map(item => skillItem(context, learning, item))
  } else if (block === 'explore-categories') expected = categoryItems(context)
  else {
    const learning = richEvidence(context)
    check(learning, 'Award evidence is unavailable.')
    expected = learning.achievements.map(item => awardItem(context, learning, item))
  }
  equal(result.data.items, expected)
}

const LEARNING_HANDLERS = Object.freeze({
  'learning-spotlight': buildLearningSpotlightData,
  'learning-stats': buildLearningStatsData,
  'continue-learning': buildContinueLearningData,
  'recommended-learning': buildRecommendedLearningData,
  'learning-path': buildLearningPathData,
  'skills-development': buildSkillsDevelopmentData,
  'explore-categories': buildExploreCategoriesData,
  achievements: buildAchievementsData
})

module.exports = {
  buildLearningSpotlightData, buildLearningStatsData, buildContinueLearningData, buildRecommendedLearningData,
  buildLearningPathData, buildSkillsDevelopmentData, buildExploreCategoriesData, buildAchievementsData,
  buildPersonalizedHeroData, resolvePersonalizedHeroData, validatePersonalizedHeroResult,
  validateBlockSources, validateLearningHandlerResult, LEARNING_HANDLERS
}
