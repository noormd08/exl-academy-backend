const { createTextGenerationClient, getTextGenerationConfig } = require('../actions/shared/text-generation')
const { createOllamaClient, getOllamaConfig } = require('../actions/shared/ollama')
const { getProviderStreamErrorCode } = require('../scripts/mock-for-you')
const { buildCompleteGuideEvents, streamCompleteGuideEvents } = require('../actions/ai-content/complete-guide-page')

const request = {
  systemInstruction: { parts: [{ text: 'System ' }, { text: 'instructions.' }] },
  contents: [{ role: 'user', parts: [{ text: 'User prompt.' }] }],
  generationConfig: { responseMimeType: 'application/json', responseSchema: {
    type: 'OBJECT', properties: { result: { type: 'STRING' } }, required: ['result']
  } }
}

function response (frames) {
  const bytes = Buffer.from(frames.map(frame => JSON.stringify(frame)).join('\n') + '\n')
  return {
    ok: true,
    body: (async function * () {
      for (let i = 0; i < bytes.length; i += 7) yield bytes.subarray(i, i + 7)
    })()
  }
}

describe('local Ollama provider', () => {
  it('selects Ollama explicitly and never constructs Copilot on failure', async () => {
    const createOllamaClient = jest.fn(() => createOllamaClientForTest())
    const createCopilotClient = jest.fn()
    const env = { LLM_PROVIDER: 'ollama' }
    expect(getTextGenerationConfig(env)).toEqual({
      provider: 'ollama', model: 'qwen3:30b-a3b-instruct-2507-q4_K_M'
    })
    const client = createTextGenerationClient({ env, createOllamaClient, createCopilotClient })
    await expect(client.generateContent(request)).rejects.toMatchObject({ code: 'OLLAMA_UNAVAILABLE' })
    expect(createCopilotClient).not.toHaveBeenCalled()
  })

  it('maps prompts and schemas and streams fragmented UTF-8 from the local API', async () => {
    const fetchImpl = jest.fn(async () => response([
      { message: { content: '{"result":"café' }, done: false },
      { message: { content: '"}' }, done: true, done_reason: 'stop' }
    ]))
    const client = createOllamaClient({ fetchImpl })
    const chunks = []
    for await (const chunk of client.streamContent(request)) chunks.push(chunk)
    expect(chunks.join('')).toBe('{"result":"café"}')
    const [url, options] = fetchImpl.mock.calls[0]
    expect(url).toBe('http://127.0.0.1:11434/api/chat')
    expect(JSON.parse(options.body)).toEqual({
      model: 'qwen3:30b-a3b-instruct-2507-q4_K_M',
      messages: [
        { role: 'system', content: 'System instructions.' },
        { role: 'user', content: 'User prompt.' }
      ],
      stream: true,
      truncate: false,
      options: { num_ctx: 16384 },
      format: { type: 'object', properties: { result: { type: 'string' } }, required: ['result'] }
    })
    await expect(client.generateContent(request)).resolves.toBe('{"result":"café"}')
  })

  it('uses JSON mode only when requested, preserving plain-text guide streams', async () => {
    const fetchImpl = jest.fn(async () => response([{ message: { content: 'text' }, done: true }]))
    const client = createOllamaClient({ fetchImpl, env: { OLLAMA_MODEL: 'qwen3:test' } })
    await client.generateContent({ ...request, generationConfig: { responseMimeType: 'text/plain' } })
    expect(JSON.parse(fetchImpl.mock.calls[0][1].body)).not.toHaveProperty('format')
    await client.generateContent({ ...request, generationConfig: { responseMimeType: 'application/json' } })
    expect(JSON.parse(fetchImpl.mock.calls[1][1].body).format).toBe('json')
    expect(() => getOllamaConfig({ OLLAMA_MODEL: 'qwen3:cloud' })).toThrow('local model')
  })

  it.each([
    [[{ message: { content: 'partial' }, done: false }], 'OLLAMA_INCOMPLETE_RESPONSE'],
    [[{ message: { content: 'partial' }, done: true, done_reason: 'length' }], 'OLLAMA_INCOMPLETE_RESPONSE'],
    [[{ error: 'private error', done: true }], 'OLLAMA_INVALID_RESPONSE'],
    [[{ message: { content: '' }, done: true }], 'OLLAMA_INCOMPLETE_RESPONSE']
  ])('rejects invalid or incomplete streams', async (frames, code) => {
    const client = createOllamaClient({ fetchImpl: async () => response(frames) })
    await expect(client.generateContent(request)).rejects.toMatchObject({ code })
  })

  it('reports a missing model without triggering Copilot', async () => {
    const cancel = jest.fn(async () => {})
    const client = createOllamaClient({
      fetchImpl: async () => ({ ok: false, status: 404, body: { cancel } })
    })
    let failure
    try { await client.generateContent(request) } catch (error) { failure = error }
    expect(failure.code).toBe('OLLAMA_MODEL_NOT_FOUND')
    expect(getProviderStreamErrorCode(failure)).toBe('OLLAMA_MODEL_NOT_FOUND')
    expect(cancel).toHaveBeenCalledTimes(1)
  })

  it('cancels the local request on caller abort', async () => {
    const controller = new AbortController()
    let runtimeSignal
    const client = createOllamaClient({
      fetchImpl: (url, options) => new Promise((resolve, reject) => {
        runtimeSignal = options.signal
        runtimeSignal.addEventListener('abort', () => reject(new Error('aborted')), { once: true })
      })
    })
    const pending = client.generateContent(request, { signal: controller.signal })
    controller.abort()
    await expect(pending).rejects.toMatchObject({ code: 'OLLAMA_CANCELLED' })
    expect(runtimeSignal.aborted).toBe(true)
  })

  it('aborts the local request if the consumer stops reading', async () => {
    let runtimeSignal
    const client = createOllamaClient({
      fetchImpl: async (url, options) => {
        runtimeSignal = options.signal
        return response([{ message: { content: 'first' }, done: false }])
      }
    })
    const iterator = client.streamContent(request)
    expect(await iterator.next()).toEqual({ value: 'first', done: false })
    await iterator.return()
    expect(runtimeSignal.aborted).toBe(true)
  })

  it('times out a stalled request without switching providers', async () => {
    jest.useFakeTimers()
    try {
      const client = createOllamaClient({
        fetchImpl: (url, options) => new Promise((resolve, reject) => {
          options.signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true })
        })
      })
      const pending = client.generateContent(request)
      jest.advanceTimersByTime(300000)
      await expect(pending).rejects.toMatchObject({ code: 'OLLAMA_TIMEOUT' })
    } finally {
      jest.useRealTimers()
    }
  })

  it.each(['DEMO_USER_011', 'DEMO_USER_012', 'DEMO_USER_013', 'DEMO_USER_014'])(
    'streams a guide through the Ollama adapter for %s', async learnerId => {
      const fetchImpl = jest.fn(async (url, options) => {
        const sent = JSON.parse(options.body)
        const input = JSON.parse(sent.messages[1].content)
        const content = JSON.stringify({ sections: [{
          block: 'recommended-learnings', tokens: [input.candidates.discovery[0].token]
        }] })
        return response([{ message: { content }, done: true, done_reason: 'stop' }])
      })
      const createClient = () => createOllamaClient({ fetchImpl })
      const events = []
      for await (const event of streamCompleteGuideEvents({ learnerId, query: 'Find relevant learning' }, {
        provider: { createClient }
      })) events.push(event)
      expect(events.map(event => event.type)).toEqual(['section', 'section', 'done'])
      expect(events[1].block).toBe('recommended-learnings')
      expect(fetchImpl).toHaveBeenCalledTimes(1)
      const sent = JSON.parse(fetchImpl.mock.calls[0][1].body)
      expect(sent.format).toMatchObject({
        type: 'object', required: ['sections'], additionalProperties: false,
        properties: { sections: {
          type: 'array', minItems: 1, maxItems: 5,
          items: { required: ['block', 'tokens'], additionalProperties: false }
        } }
      })
      expect(sent.messages[0].content).toContain('Each section contains')
      expect(sent.messages[0].content).toContain('`block` and a nonempty `tokens` array')
      expect(sent.messages[0].content).not.toContain('Return one JSON object per section, separated')
    }
  )

  it('buffers structured sections until the model has completed and validates the whole response', async () => {
    let release
    const gate = new Promise(resolve => { release = resolve })
    const fetchImpl = async (url, options) => {
      const input = JSON.parse(JSON.parse(options.body).messages[1].content)
      const content = JSON.stringify({ sections: [{
        block: 'recommended-learnings', tokens: [input.candidates.discovery[0].token]
      }] })
      return {
        ok: true,
        body: (async function * () {
          yield Buffer.from(`${JSON.stringify({ message: { content }, done: false })}\n`)
          await gate
          yield Buffer.from(`${JSON.stringify({ message: { content: '' }, done: true, done_reason: 'stop' })}\n`)
        })()
      }
    }
    const iterator = streamCompleteGuideEvents({ learnerId: 'DEMO_USER_013' }, {
      provider: { createClient: () => createOllamaClient({ fetchImpl }) }
    })
    expect((await iterator.next()).value.block).toBe('personalized-hero-carousel')
    let resolved = false
    const next = iterator.next().then(value => { resolved = true; return value })
    await new Promise(resolve => setImmediate(resolve))
    expect(resolved).toBe(false)
    release()
    expect((await next).value.block).toBe('recommended-learnings')
    expect((await iterator.next()).value.type).toBe('done')
    await iterator.return()
  })

  it('retries malformed structured output without exposing partial sections', async () => {
    let calls = 0
    const fetchImpl = async (url, options) => {
      calls++
      const sent = JSON.parse(options.body)
      const input = JSON.parse(sent.messages[1].content)
      if (calls === 1) return response([{ message: { content: '{"sections":' }, done: true }])
      expect(sent.messages[0].content).toContain('each section must contain only block and tokens')
      return response([{ message: { content: JSON.stringify({ sections: [{
        block: 'recommended-learnings', tokens: [input.candidates.discovery[0].token]
      }] }) }, done: true }])
    }
    const events = []
    for await (const event of streamCompleteGuideEvents({ learnerId: 'DEMO_USER_013' }, {
      provider: { createClient: () => createOllamaClient({ fetchImpl }) },
      wait: jest.fn().mockResolvedValue()
    })) events.push(event)
    expect(calls).toBe(2)
    expect(events.map(event => event.type)).toEqual(['section', 'section', 'done'])
  })

  it('rejects unavailable tokens in structured responses instead of inventing source data', async () => {
    const fetchImpl = async () => response([{ message: { content: JSON.stringify({
      sections: [{ block: 'recommended-learnings', tokens: ['{{candidate:invented}}'] }]
    }) }, done: true }])
    await expect(buildCompleteGuideEvents({ learnerId: 'DEMO_USER_013' }, {
      provider: { createClient: () => createOllamaClient({ fetchImpl }) }
    })).rejects.toThrow('Guide item reference is unavailable')
  })

  it('rejects a token from a different candidate pool', async () => {
    const fetchImpl = async (url, options) => {
      const input = JSON.parse(JSON.parse(options.body).messages[1].content)
      return response([{ message: { content: JSON.stringify({
        sections: [{ block: 'recommended-learnings', tokens: [input.candidates.started[0].token] }]
      }) }, done: true }])
    }
    await expect(buildCompleteGuideEvents({ learnerId: 'DEMO_USER_013' }, {
      provider: { createClient: () => createOllamaClient({ fetchImpl }) }
    })).rejects.toThrow('Guide item reference is unavailable')
  })

  it('rejects unsupported structured fields even if a model bypasses its schema', async () => {
    const fetchImpl = async (url, options) => {
      const input = JSON.parse(JSON.parse(options.body).messages[1].content)
      return response([{ message: { content: JSON.stringify({ sections: [{
        block: 'recommended-learnings', tokens: [input.candidates.discovery[0].token], extra: 'unexpected'
      }] }) }, done: true }])
    }
    await expect(buildCompleteGuideEvents({ learnerId: 'DEMO_USER_013' }, {
      provider: { createClient: () => createOllamaClient({ fetchImpl }) }
    })).rejects.toThrow('structured guide section')
  })
})

function createOllamaClientForTest () {
  return createOllamaClient({ fetchImpl: async () => { throw new Error('offline') } })
}
