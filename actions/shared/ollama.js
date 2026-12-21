const { TextGenerationError } = require('./text-generation-error')
const { convertSchema } = require('./response-schema')

const DEFAULT_MODEL = 'qwen3:30b-a3b-instruct-2507-q4_K_M'
const TIMEOUT_MS = 300000
const MAX_FRAME_LENGTH = 1000000

class OllamaError extends TextGenerationError {
  constructor (status, message, code) {
    super('ollama', status, message, { code })
    this.name = 'OllamaError'
  }
}

function getOllamaConfig (env = process.env) {
  const model = env.OLLAMA_MODEL ?? DEFAULT_MODEL
  if (typeof model !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._:/-]*$/.test(model) ||
      /(?:-cloud|:cloud)$/i.test(model)) {
    throw new OllamaError(503, 'OLLAMA_MODEL must be a local model name.', 'OLLAMA_MODEL_INVALID')
  }
  return { model }
}

function textFromParts (parts) {
  if (!Array.isArray(parts) || !parts.length || parts.some(part => typeof part?.text !== 'string')) {
    throw new OllamaError(400, 'Ollama requests must contain text-only prompts.', 'OLLAMA_INVALID_REQUEST')
  }
  return parts.map(part => part.text).join('')
}

function buildOllamaRequest (request, model, contextWindow = 16384) {
  if (!Number.isSafeInteger(contextWindow) || contextWindow < 1024 || contextWindow > 262144) {
    throw new OllamaError(400, 'Invalid Ollama context window.', 'OLLAMA_INVALID_REQUEST')
  }
  if (!Array.isArray(request?.contents) || !request.contents.length) {
    throw new OllamaError(400, 'Ollama requests must include user text.', 'OLLAMA_INVALID_REQUEST')
  }
  const messages = [
    { role: 'system', content: textFromParts(request?.systemInstruction?.parts) },
    ...request.contents.map(content => {
      if (content?.role !== 'user') {
        throw new OllamaError(400, 'Ollama requests support user text only.', 'OLLAMA_INVALID_REQUEST')
      }
      return { role: 'user', content: textFromParts(content.parts) }
    })
  ]
  const config = request.generationConfig
  return {
    model,
    messages,
    stream: true,
    truncate: false,
    options: { num_ctx: contextWindow },
    ...(config?.responseSchema ? { format: convertSchema(config.responseSchema) }
      : config?.responseMimeType === 'application/json' ? { format: 'json' } : {})
  }
}

function createOllamaClient ({ env = process.env, fetchImpl = fetch } = {}) {
  const { model } = getOllamaConfig(env)
  async function * streamContent (request, { signal, contextWindow } = {}) {
    const configuredWindow = env.OLLAMA_CONTEXT_WINDOW
    if (configuredWindow !== undefined && !/^[1-9]\d*$/.test(configuredWindow)) {
      throw new OllamaError(503, 'OLLAMA_CONTEXT_WINDOW must be a whole number.', 'OLLAMA_INVALID_CONFIG')
    }
    const body = buildOllamaRequest(request, model, configuredWindow === undefined
      ? contextWindow : Number(configuredWindow))
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
    const combinedSignal = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal
    let response
    let finished = false
    let hasText = false
    try {
      response = await fetchImpl('http://127.0.0.1:11434/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        redirect: 'error',
        signal: combinedSignal
      })
      if (!response.ok) {
        if (response.body) await response.body.cancel()
        if (response.status === 404) {
          throw new OllamaError(503, 'Ollama model not found. Pull the configured model and retry.', 'OLLAMA_MODEL_NOT_FOUND')
        }
        throw new OllamaError(502, `Ollama rejected the request (HTTP ${response.status}). Check the model and context size.`, 'OLLAMA_REQUEST_FAILED')
      }
      if (!response.body) throw new OllamaError(502, 'Ollama returned no response stream.', 'OLLAMA_INVALID_RESPONSE')
      const decoder = new TextDecoder()
      let buffer = ''
      const parseFrame = line => {
        let frame
        try {
          frame = JSON.parse(line)
        } catch {
          throw new OllamaError(502, 'Ollama returned invalid stream data.', 'OLLAMA_INVALID_RESPONSE')
        }
        if (!frame || typeof frame !== 'object' || frame.error || typeof frame.done !== 'boolean' || finished ||
            (frame.message?.content !== undefined && typeof frame.message.content !== 'string')) {
          throw new OllamaError(502, 'Ollama returned an invalid stream frame.', 'OLLAMA_INVALID_RESPONSE')
        }
        if (frame.done) {
          if (frame.done_reason && frame.done_reason !== 'stop') {
            throw new OllamaError(502, 'Ollama did not complete its response.', 'OLLAMA_INCOMPLETE_RESPONSE')
          }
          finished = true
        }
        return frame.message?.content ?? ''
      }
      for await (const chunk of response.body) {
        buffer += decoder.decode(chunk, { stream: true })
        if (buffer.length > MAX_FRAME_LENGTH) throw new OllamaError(502, 'Ollama stream frame is too large.', 'OLLAMA_INVALID_RESPONSE')
        let newline
        while ((newline = buffer.indexOf('\n')) !== -1) {
          const line = buffer.slice(0, newline).trim()
          buffer = buffer.slice(newline + 1)
          if (!line) continue
          const text = parseFrame(line)
          if (text) {
            hasText = true
            yield text
          }
        }
      }
      buffer += decoder.decode()
      if (buffer.trim()) {
        const text = parseFrame(buffer.trim())
        if (text) {
          hasText = true
          yield text
        }
      }
      if (!finished || !hasText) {
        throw new OllamaError(502, 'Ollama returned an incomplete or empty response.', 'OLLAMA_INCOMPLETE_RESPONSE')
      }
    } catch (error) {
      if (error instanceof OllamaError) throw error
      if (signal?.aborted) throw new OllamaError(499, 'Ollama generation was cancelled.', 'OLLAMA_CANCELLED')
      if (controller.signal.aborted) throw new OllamaError(503, 'Ollama generation timed out.', 'OLLAMA_TIMEOUT')
      throw new OllamaError(503, 'Unable to reach the local Ollama service.', 'OLLAMA_UNAVAILABLE')
    } finally {
      clearTimeout(timer)
      controller.abort()
    }
  }

  async function generateContent (request, options) {
    let result = ''
    for await (const chunk of streamContent(request, options)) result += chunk
    return result
  }
  return { generateContent, streamContent, guideOutputFormat: 'structured' }
}

module.exports = { DEFAULT_MODEL, OllamaError, buildOllamaRequest, createOllamaClient, getOllamaConfig }
