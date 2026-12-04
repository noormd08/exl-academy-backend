/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const ENTITIES = Object.freeze({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
})

function escapeHtmlText (value) {
  if (typeof value !== 'string' && !(typeof value === 'number' && Number.isFinite(value))) {
    throw new TypeError('HTML text must be a string or finite number.')
  }
  return String(value).replace(/[&<>"']/g, character => ENTITIES[character])
}

function displayFactValue (value) {
  return Array.isArray(value) ? value.map(escapeHtmlText).join(', ') : escapeHtmlText(value)
}

module.exports = { escapeHtmlText, displayFactValue }
