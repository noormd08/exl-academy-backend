/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { CURRICULUM, LESSON_TYPES } = require('./mock-catalog-content')
const { validateExpandedCatalog, BASELINE_SHA256, NOTICE } = require('../actions/mock-catalog/validation')
const { writeProtectedJson } = require('../actions/shared/atomic-json')

const ORIGINAL_PATH = path.join(__dirname, 'for-you-catalog.json')
const OUTPUT_PATH = path.join(__dirname, '../mocks/for-you-catalog.v2.mock.json')
const serialize = catalog => `${JSON.stringify(catalog, null, 2)}\n`

function generateExpandedCatalog (original) {
  assert.equal(createHash('sha256').update(serialize(original)).digest('hex'), BASELINE_SHA256,
    'The original catalog differs from the approved 19-course/9-program baseline')
  const courses = []
  const programs = []
  const courseId = (track, key) => `course:demo-v2-${track}-${key}`
  for (const track of CURRICULUM) {
    const lessons = track.lessons.trim().split('\n').map(line => {
      const values = line.split('|')
      assert.ok(values.length === 5 || values.length === 6, `Invalid fixed lesson row in ${track.key}`)
      const [key, title, kind, focus, outcome, prerequisites = ''] = values
      assert.ok(Object.hasOwn(LESSON_TYPES, kind), `Unknown lesson type: ${kind}`)
      return { key, title, kind, focus, outcome, prerequisites: prerequisites ? prerequisites.split(',') : [] }
    })
    for (const lesson of lessons) {
      const type = LESSON_TYPES[lesson.kind]
      courses.push({
        id: courseId(track.key, lesson.key),
        title: `Demo: ${lesson.title}`,
        description: `${lesson.outcome}. ${type.activity}`,
        typeLabel: 'Course',
        category: track.category,
        subcategory: track.subcategory,
        difficulty: type.difficulty,
        durationMinutes: type.durationMinutes,
        skills: [track.skill, lesson.focus],
        language: 'en',
        instructor: 'Fictional Demo Learning Team',
        thumbnail: null,
        published: true,
        deliveryFormat: type.deliveryFormat,
        prerequisites: lesson.prerequisites.map(key => courseId(track.key, key)),
        source: 'synthetic-demo'
      })
    }
    const sequence = track.sequence.map(key => {
      const lesson = lessons.find(item => item.key === key)
      assert.ok(lesson, `Unknown explicit program member ${track.key}/${key}`)
      return lesson
    })
    programs.push({
      id: `learningProgram:demo-v2-${track.key}`,
      title: `Demo Program: ${track.programTitle}`,
      description: track.programDescription,
      typeLabel: 'Learning program',
      category: track.category,
      courseIds: sequence.map(lesson => courseId(track.key, lesson.key)),
      learningObjectives: sequence.slice(-3).map(lesson => lesson.outcome),
      durationMinutes: sequence.reduce((sum, lesson) => sum + LESSON_TYPES[lesson.kind].durationMinutes, 0),
      source: 'synthetic-demo'
    })
  }
  const catalog = {
    schemaVersion: 1,
    catalogVersion: 2,
    demoOnly: true,
    source: 'synthetic-demo-expansion',
    baselineSha256: BASELINE_SHA256,
    notice: NOTICE,
    courses: [...structuredClone(original.courses), ...courses],
    learningPrograms: [...structuredClone(original.learningPrograms), ...programs]
  }
  validateExpandedCatalog(catalog)
  return catalog
}

function writeCatalogAtomically (output, catalog) {
  validateExpandedCatalog(catalog)
  writeProtectedJson(output, serialize(catalog), [ORIGINAL_PATH])
}

function main () {
  assert.ok(process.argv.length === 2 || (process.argv.length === 3 && process.argv[2] === '--check'),
    'Usage: node scripts/generate-mock-catalog.js [--check]; output is fixed to the expanded fixture')
  if (process.argv[2] === '--check') {
    const catalog = JSON.parse(fs.readFileSync(OUTPUT_PATH, 'utf8'))
    const result = validateExpandedCatalog(catalog)
    let original
    try {
      original = JSON.parse(fs.readFileSync(ORIGINAL_PATH, 'utf8'))
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
      console.warn('Original local catalog is absent; only direct source equality is skipped. Embedded baseline fingerprint is still validated.')
    }
    if (original) {
      assert.deepEqual(catalog.courses.slice(0, 19), original.courses, 'Original courses changed')
      assert.deepEqual(catalog.learningPrograms.slice(0, 9), original.learningPrograms, 'Original programs changed')
    }
    console.log(JSON.stringify(result, null, 2))
    return
  }
  const original = JSON.parse(fs.readFileSync(ORIGINAL_PATH, 'utf8'))
  const catalog = generateExpandedCatalog(original)
  writeCatalogAtomically(OUTPUT_PATH, catalog)
  console.log(`Generated ${catalog.courses.length} courses and ${catalog.learningPrograms.length} learning programs; original source unchanged.`)
}

if (require.main === module) {
  try {
    main()
  } catch (error) {
    console.error(`Mock catalog generation/validation failed: ${error.message}`)
    process.exitCode = 1
  }
}

module.exports = { generateExpandedCatalog, writeCatalogAtomically }
