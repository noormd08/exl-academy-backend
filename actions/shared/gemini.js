/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const { TextGenerationError } = require('./text-generation-error')

class GeminiError extends TextGenerationError {
  constructor (status, message, { retryable = false } = {}) {
    super('gemini', status, message, { retryable })
    this.name = 'GeminiError'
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

  async function * streamAttempt (request, signal) {
    let response
    try {
      response = await (options.fetch || fetch)(`https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify(request),
        redirect: 'error',
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(30000)]) : AbortSignal.timeout(30000)
      })
    } catch {
      throw new GeminiError(502, 'Could not reach the AI service. Check the connection and try again.')
    }
    if (!response.ok) {
      const status = [429, 503].includes(response.status) ? response.status : 502
      let reason = ''
      if (response.status === 400) {
        let details
        try {
          details = await response.json()
        } catch {
          details = null
        }
        const message = typeof details?.error?.message === 'string' ? details.error.message : ''
        if (/too (?:complex|large)|complexity/i.test(message)) reason = '; provider reason: request too complex'
        else if (/schema/i.test(message)) reason = '; provider reason: schema rejected'
      } else if (response.body) {
        await response.body.cancel()
      }
      throw new GeminiError(status, `Gemini streaming failed (HTTP ${response.status}; stage: initial response${reason}).`, {
        retryable: response.status === 503
      })
    }
    if (!response.body) throw new GeminiError(502, 'Gemini returned no response stream.')
    const decoder = new TextDecoder()
    let buffer = ''
    let finished = false
    let hasText = false
    let dataFrames = 0
    let candidateFrames = 0
    let promptBlocked = false
    const parseFrame = frame => {
      const data = frame.split(/\r?\n/).filter(line => line.startsWith('data:'))
        .map(line => line.slice(5).trimStart()).join('\n')
      if (!data || data === '[DONE]') return ''
      dataFrames++
      let payload
      try { payload = JSON.parse(data) } catch { throw new GeminiError(502, 'Gemini returned an invalid stream frame.') }
      if (payload.error) {
        const code = Number.isInteger(payload.error.code) ? payload.error.code : 502
        const status = ['UNAVAILABLE', 'RESOURCE_EXHAUSTED', 'INTERNAL', 'PERMISSION_DENIED', 'FAILED_PRECONDITION']
          .includes(payload.error.status) ? payload.error.status : 'unknown'
        throw new GeminiError([429, 503].includes(code) ? code : 502, `Gemini streaming failed (HTTP ${code}; stage: stream; provider status: ${status}).`, {
          retryable: code === 503
        })
      }
      if (payload.promptFeedback?.blockReason && payload.promptFeedback.blockReason !== 'BLOCK_REASON_UNSPECIFIED') {
        promptBlocked = true
      }
      const candidate = payload.candidates?.[0]
      if (candidate) candidateFrames++
      if (candidate?.finishReason && candidate.finishReason !== 'STOP') {
        throw new GeminiError(502, 'Gemini did not complete the generated content.')
      }
      if (candidate?.finishReason === 'STOP') finished = true
      const text = candidate?.content?.parts?.map(part => part.text || '').join('') || ''
      if (text) hasText = true
      return text
    }
    for await (const chunk of response.body) {
      buffer += decoder.decode(chunk, { stream: true })
      if (buffer.length > 200000) throw new GeminiError(502, 'Gemini stream frame exceeds the size limit.')
      let match
      while ((match = buffer.match(/\r?\n\r?\n/))) {
        const frame = buffer.slice(0, match.index)
        buffer = buffer.slice(match.index + match[0].length)
        const text = parseFrame(frame)
        if (text) yield text
      }
    }
    buffer += decoder.decode()
    if (buffer.trim()) {
      const text = parseFrame(buffer)
      if (text) yield text
    }
    if (!hasText || !finished) {
      throw new GeminiError(502, `Gemini returned an incomplete response stream (data frames: ${dataFrames}, candidate frames: ${candidateFrames}, text: ${hasText}, stopped: ${finished}, prompt blocked: ${promptBlocked}).`)
    }
  }

  async function * streamContent (request, { signal, maxAttempts = 3 } = {}) {
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      let emitted = false
      try {
        for await (const text of streamAttempt(request, signal)) {
          emitted = true
          yield text
        }
        return
      } catch (error) {
        if (!(error instanceof GeminiError) || error.status !== 503 || signal?.aborted) throw error
        if (emitted || attempt === maxAttempts - 1) {
          error.message += ` (attempts: ${attempt + 1}; text emitted: ${emitted})`
          throw error
        }
        const delay = 500 * (2 ** attempt) + Math.floor(Math.random() * 250)
        await (options.wait || (ms => new Promise(resolve => setTimeout(resolve, ms))))(delay)
      }
    }
  }

  return { generateContent, streamContent }
}

module.exports = { createGeminiClient, GeminiError }
