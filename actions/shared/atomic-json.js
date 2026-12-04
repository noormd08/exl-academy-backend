/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

function writeProtectedJson (output, contents, protectedPaths) {
  for (const source of protectedPaths) {
    assert.notEqual(path.resolve(output), path.resolve(source), 'The source fixture must never be overwritten')
    const original = path.join(fs.realpathSync(path.dirname(source)), path.basename(source))
    assert.notEqual(path.join(fs.realpathSync(path.dirname(output)), path.basename(output)), original,
      'The source fixture must never be overwritten through a directory alias')
  }
  let existing
  try {
    existing = fs.lstatSync(output)
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  assert.ok(!existing || !existing.isSymbolicLink(), 'Refusing a symbolic-link output')
  // Keep the temporary file on the destination filesystem for an atomic final rename.
  const temporary = path.join(path.dirname(output), `.${path.basename(output)}.${process.pid}.tmp`)
  let created = false
  try {
    const descriptor = fs.openSync(temporary, 'wx')
    created = true
    try {
      fs.writeFileSync(descriptor, contents)
    } finally {
      fs.closeSync(descriptor)
    }
    fs.renameSync(temporary, output)
    created = false
  } finally {
    if (created) fs.unlinkSync(temporary)
  }
}

module.exports = { writeProtectedJson }
