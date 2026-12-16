const { createTextGenerationClient, getTextGenerationConfig } = require('../actions/shared/text-generation')
const {
  AUTH_ENV_KEYS,
  buildCliRuntimeEnv,
  createCopilotClient,
  createSessionOptions,
  getCopilotConfig,
  listCopilotModels,
  providerError,
  toCopilotMessage
} = require('../actions/shared/copilot')

const request = {
  systemInstruction: { parts: [{ text: 'Use only the supplied prompt.' }] },
  contents: [{ role: 'user', parts: [{ text: 'Write a short response.' }] }],
  generationConfig: {
    responseSchema: {
      type: 'OBJECT',
      properties: {
        message: { type: 'STRING' },
        items: { type: 'ARRAY', items: { type: 'INTEGER' } }
      },
      required: ['message', 'items']
    }
  }
}

function fakeRuntime (onCreateSession = () => {}) {
  const handlers = new Map()
  const session = {
    sessionId: 'session-test',
    on: jest.fn((name, handler) => {
      handlers.set(name, handler)
      return () => handlers.delete(name)
    }),
    sendAndWait: jest.fn(async () => {
      onCreateSession({ handlers, session })
      return { data: { content: '{"message":"ok","items":[1]}' } }
    }),
    abort: jest.fn(async () => {})
  }
  const client = {
    start: jest.fn(async () => {}),
    createSession: jest.fn(async options => {
      client.sessionOptions = options
      return session
    }),
    deleteSession: jest.fn(async () => {}),
    stop: jest.fn(async () => {}),
    listModels: jest.fn(async () => [{ id: 'account-model' }])
  }
  return { client, session, handlers }
}

describe('Copilot provider selection and authentication', () => {
  it('keeps Gemini as the default and selects Copilot only when requested', () => {
    const geminiFactory = jest.fn(() => ({ provider: 'gemini' }))
    const copilotFactory = jest.fn(() => ({ provider: 'copilot' }))

    expect(getTextGenerationConfig({})).toEqual({ provider: 'gemini', model: 'gemini-3.5-flash-lite' })
    expect(createTextGenerationClient({ env: {}, createGeminiClient: geminiFactory })).toEqual({ provider: 'gemini' })
    expect(createTextGenerationClient({
      env: { LLM_PROVIDER: 'copilot', COPILOT_AUTH: 'cli', COPILOT_MODEL: 'auto' },
      createCopilotClient: copilotFactory
    })).toEqual({ provider: 'copilot' })
    expect(copilotFactory).toHaveBeenCalledWith({
      env: { LLM_PROVIDER: 'copilot', COPILOT_AUTH: 'cli', COPILOT_MODEL: 'auto' },
      onUsage: undefined
    })
    expect(geminiFactory).toHaveBeenCalledTimes(1)
  })

  it('rejects unknown providers and non-CLI Copilot authentication', () => {
    expect(() => getTextGenerationConfig({ LLM_PROVIDER: 'unknown' }))
      .toThrow(expect.objectContaining({ code: 'LLM_PROVIDER_INVALID' }))
    expect(() => getCopilotConfig({ COPILOT_AUTH: 'token' }))
      .toThrow(expect.objectContaining({ code: 'COPILOT_AUTH_MODE_INVALID' }))
  })

  it('removes token overrides only from the child runtime environment', () => {
    const env = {
      COPILOT_GITHUB_TOKEN: 'copilot-token',
      GH_TOKEN: 'gh-token',
      GITHUB_TOKEN: 'github-token',
      COPILOT_API_KEY: 'sdk-key',
      GITHUB_COPILOT_API_TOKEN: 'direct-api-token',
      COPILOT_API_URL: 'https://copilot.example/api',
      COPILOT_PROVIDER_API_KEY: 'provider-key',
      COPILOT_AUTH: 'cli',
      COPILOT_CLI_PATH: '/opt/copilot',
      PATH: '/usr/bin'
    }
    const runtimeEnv = buildCliRuntimeEnv(env)

    for (const key of AUTH_ENV_KEYS) expect(runtimeEnv).not.toHaveProperty(key)
    expect(runtimeEnv).toMatchObject({
      COPILOT_AUTH: 'cli',
      COPILOT_CLI_PATH: '/opt/copilot',
      PATH: '/usr/bin',
      COPILOT_TELEMETRY_DISABLED: 'true'
    })
    expect(env.COPILOT_GITHUB_TOKEN).toBe('copilot-token')
    expect(env.GH_TOKEN).toBe('gh-token')
    expect(env.GITHUB_TOKEN).toBe('github-token')
    expect(env.GITHUB_COPILOT_API_TOKEN).toBe('direct-api-token')
    expect(env.COPILOT_API_URL).toBe('https://copilot.example/api')
  })

  it('requires an absolute optional CLI path and defaults the model to auto', () => {
    expect(getCopilotConfig({ COPILOT_AUTH: 'cli' })).toEqual({ model: 'auto', cliPath: undefined })
    expect(() => getCopilotConfig({ COPILOT_AUTH: 'cli', COPILOT_CLI_PATH: 'copilot' }))
      .toThrow(expect.objectContaining({ code: 'COPILOT_CLI_PATH_INVALID' }))
  })
})

describe('Copilot adapter contracts', () => {
  it('preserves prompt text and converts Gemini structured schemas to JSON Schema', () => {
    expect(toCopilotMessage(request)).toEqual({
      systemMessage: 'Use only the supplied prompt.',
      message: {
        prompt: 'Write a short response.',
        responseSchema: {
          type: 'object',
          properties: {
            message: { type: 'string' },
            items: { type: 'array', items: { type: 'integer' } }
          },
          required: ['message', 'items']
        }
      }
    })
  })

  it('disables agent tools and ambient configuration discovery', () => {
    const options = createSessionOptions({ model: 'auto' }, 'Exact prompt')
    expect(options).toMatchObject({
      enableConfigDiscovery: false,
      systemMessage: { mode: 'replace', content: 'Exact prompt' },
      tools: { availableTools: [] },
      agents: { includedBuiltinAgents: [], definitions: [] },
      skills: { enabled: false },
      instructions: { skipCustomInstructions: true, onDemandDiscovery: false },
      hooks: { enableRepositoryHooks: false, enableHostHooks: false },
      mcp: { servers: {} },
      plugins: { directories: [] },
      state: {
        memory: { enabled: false },
        enableCrossSessionStore: false,
        skipEmbeddingRetrieval: true,
        infiniteSessions: { enabled: false }
      }
    })
  })

  it('adapts generated content and deletes its temporary session', async () => {
    const runtime = fakeRuntime()
    const provider = createCopilotClient({
      env: { COPILOT_AUTH: 'cli' },
      createRuntimeClient: () => runtime.client
    })

    await expect(provider.generateContent(request)).resolves.toBe('{"message":"ok","items":[1]}')
    expect(runtime.client.createSession).toHaveBeenCalledWith(expect.objectContaining({
      model: 'auto',
      tools: { availableTools: [] }
    }))
    expect(runtime.client.deleteSession).toHaveBeenCalledWith('session-test')
    expect(runtime.client.stop).toHaveBeenCalledTimes(1)
  })

  it('streams text deltas and forwards only available usage metrics', async () => {
    const onUsage = jest.fn()
    const runtime = fakeRuntime(({ handlers }) => {
      handlers.get('assistant.message_delta')?.({ data: { deltaContent: 'streamed ' } })
      handlers.get('assistant.message_delta')?.({ data: { deltaContent: 'text' } })
      handlers.get('assistant.usage')?.({
        data: { inputTokens: 7, outputTokens: 2, cost: 0.01, apiCallId: 'not-exposed' }
      })
    })
    const provider = createCopilotClient({
      env: { COPILOT_AUTH: 'cli' },
      onUsage,
      createRuntimeClient: () => runtime.client
    })
    const chunks = []
    for await (const chunk of provider.streamContent(request)) chunks.push(chunk)

    expect(chunks).toEqual(['streamed ', 'text'])
    expect(onUsage).toHaveBeenCalledWith({ inputTokens: 7, outputTokens: 2, cost: 0.01 })
    expect(runtime.client.deleteSession).toHaveBeenCalledWith('session-test')
  })

  it('aborts and cleans up a stream when its request is cancelled', async () => {
    let beginTurn
    const runtime = fakeRuntime()
    runtime.session.sendAndWait.mockImplementation(() => new Promise(resolve => { beginTurn = resolve }))
    const provider = createCopilotClient({
      env: { COPILOT_AUTH: 'cli' },
      createRuntimeClient: () => runtime.client
    })
    const controller = new AbortController()
    const iterator = provider.streamContent(request, { signal: controller.signal })

    const pending = iterator.next()
    while (!beginTurn) await new Promise(resolve => setImmediate(resolve))
    controller.abort()

    await expect(pending).rejects.toMatchObject({ code: 'COPILOT_CANCELLED' })
    expect(runtime.session.abort).toHaveBeenCalled()
    expect(runtime.client.deleteSession).toHaveBeenCalledWith('session-test')
    expect(runtime.client.stop).toHaveBeenCalledTimes(1)
  })

  it('times out and aborts a stalled provider request', async () => {
    jest.useFakeTimers()
    const runtime = fakeRuntime()
    runtime.session.sendAndWait.mockImplementation(() => new Promise(() => {}))
    const provider = createCopilotClient({
      env: { COPILOT_AUTH: 'cli' },
      createRuntimeClient: () => runtime.client
    })
    try {
      const pending = provider.generateContent(request)
      const rejection = pending.then(
        () => { throw new Error('The timed-out request unexpectedly succeeded.') },
        error => error
      )
      await jest.advanceTimersByTimeAsync(30000)
      await expect(rejection).resolves.toMatchObject({
        code: 'COPILOT_TIMEOUT',
        retryable: true
      })
      expect(runtime.session.abort).toHaveBeenCalled()
      expect(runtime.client.deleteSession).toHaveBeenCalledWith('session-test')
    } finally {
      jest.useRealTimers()
    }
  })

  it('maps authentication, rate-limit, and runtime failures without fallback', () => {
    expect(providerError(new Error('401 not authenticated')).code).toBe('COPILOT_AUTH_REQUIRED')
    expect(providerError(new Error('HTTP 429 rate limit')).status).toBe(429)
    expect(providerError(new Error('runtime unavailable'))).toMatchObject({
      provider: 'copilot',
      code: 'COPILOT_REQUEST_FAILED'
    })
    expect(providerError(new Error('aborted'), { signal: { aborted: true } })).toMatchObject({
      code: 'COPILOT_CANCELLED'
    })
  })

  it('lists account models without creating a session or generating content', async () => {
    const runtime = fakeRuntime()
    await expect(listCopilotModels({
      env: { COPILOT_AUTH: 'cli' },
      createClient: () => runtime.client
    })).resolves.toEqual([{ id: 'account-model' }])
    expect(runtime.client.listModels).toHaveBeenCalledTimes(1)
    expect(runtime.client.createSession).not.toHaveBeenCalled()
    expect(runtime.session.sendAndWait).not.toHaveBeenCalled()
  })

  it('surfaces provider and session cleanup failures', async () => {
    const runtime = fakeRuntime()
    runtime.session.sendAndWait.mockRejectedValue(new Error('401 unauthorized'))
    runtime.client.deleteSession.mockRejectedValue(new Error('delete failed'))
    const provider = createCopilotClient({
      env: { COPILOT_AUTH: 'cli' },
      createRuntimeClient: () => runtime.client
    })

    const log = jest.spyOn(console, 'error').mockImplementation(() => {})
    try {
      await expect(provider.generateContent(request)).rejects.toMatchObject({
        code: 'COPILOT_AUTH_REQUIRED',
        cleanupFailed: true
      })
      expect(runtime.client.stop).toHaveBeenCalledTimes(1)
      expect(log).toHaveBeenCalledWith('[copilot] session cleanup failed.')
    } finally {
      log.mockRestore()
    }
  })
})
