/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

class GeminiError extends Error {
  constructor (status, message) {
    super(message)
    this.name = 'GeminiError'
    this.status = status
  }
}

/** Shared REST client; preserves the existing generic-copy configuration and transport policy. */
function createGeminiClient (options = {}) {
  const apiKey = options.apiKey ?? process.env.GEMINI_API_KEY
  if (!apiKey) throw new GeminiError(503, 'GEMINI_API_KEY is missing from the backend environment.')
  const model = options.model ?? process.env.GEMINI_MODEL ?? 'gemini-3.5-flash-lite'
  if (!/^[a-zA-Z0-9._-]+$/.test(model)) throw new GeminiError(503, 'GEMINI_MODEL is invalid.')

  async function generateContent (request) {
    let response
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        response = await (options.fetch || fetch)(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify(request),
          redirect: 'error',
          signal: AbortSignal.timeout(30000)
        })
        if (response.status !== 503 || attempt === 2) break
        if (response.body) await response.body.cancel()
        const delay = 500 * (2 ** attempt) + Math.floor(Math.random() * 250)
        await (options.wait || (ms => new Promise(resolve => setTimeout(resolve, ms))))(delay)
      }
    } catch {
      throw new GeminiError(502, 'Could not reach the AI service. Check the connection and try again.')
    }
    if (!response.ok) {
      let details
      try {
        details = await response.json()
      } catch {
        details = null
      }
      const reasons = Array.isArray(details?.error?.details) ? details.error.details.map(item => item.reason) : []
      if (reasons.includes('API_KEY_INVALID') || reasons.includes('API_KEY_EXPIRED')) {
        throw new GeminiError(502, 'Gemini rejected the API key. Check GEMINI_API_KEY and restart the mock server.')
      }
      if (reasons.includes('SERVICE_DISABLED')) {
        throw new GeminiError(502, 'The Gemini API is not enabled for this Google project.')
      }
      if (reasons.some(reason => ['API_KEY_SERVICE_BLOCKED', 'API_KEY_HTTP_REFERRER_BLOCKED', 'API_KEY_IP_ADDRESS_BLOCKED'].includes(reason))) {
        throw new GeminiError(502, 'Gemini API key restrictions prevent this server from using the key.')
      }
      if (response.status === 401 || response.status === 403) throw new GeminiError(502, `Gemini denied access (HTTP ${response.status}). Check the API key, its restrictions and project access.`)
      if (response.status === 429) throw new GeminiError(429, 'Gemini rate limit reached. Try again later.')
      if (response.status === 404) throw new GeminiError(502, 'Gemini model not found or unavailable. Check GEMINI_MODEL and your project access.')
      if (response.status === 503) throw new GeminiError(503, 'Gemini is temporarily unavailable (HTTP 503). Please try again shortly.')
      throw new GeminiError(502, `Gemini could not generate the page (HTTP ${response.status}). Check the API key, model and project configuration.`)
    }
    let result
    try {
      result = await response.json()
    } catch {
      throw new GeminiError(502, 'The AI service returned an invalid response.')
    }
    const text = result?.candidates?.[0]?.content?.parts?.map(part => part.text || '').join('')
    if (!text) throw new GeminiError(502, 'The AI service returned no page content.')
    return text
  }

  return { generateContent }
}

module.exports = { createGeminiClient, GeminiError }
