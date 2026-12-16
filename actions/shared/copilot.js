const os = require('node:os')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const { CopilotClient: CopilotSdkClient, RuntimeConnection } = require('@microsoft/copilot-sdk')
const { TextGenerationError } = require('./text-generation-error')
const { convertSchema } = require('./response-schema')

const REQUEST_TIMEOUT_MS = 30000
const AUTH_ENV_KEYS = new Set([
  'COPILOT_GITHUB_TOKEN',
  'COPILOT_API_KEY',
  'COPILOT_API_TOKEN',
  'GITHUB_COPILOT_API_TOKEN',
  'COPILOT_API_URL',
  'COPILOT_ACCESS_TOKEN',
  'COPILOT_PROVIDER_API_KEY',
  'GITHUB_COPILOT_TOKEN',
  'GH_ENTERPRISE_TOKEN',
  'GH_TOKEN',
  'GITHUB_TOKEN'
])

class CopilotError extends TextGenerationError {
  constructor (status, message, { code, retryable = false } = {}) {
    super('copilot', status, message, { code, retryable })
    this.name = 'CopilotError'
  }
}

function getCopilotConfig (env = process.env) {
  if (env.COPILOT_AUTH !== 'cli') {
    throw new CopilotError(503, 'Set COPILOT_AUTH=cli to use the signed-in Copilot CLI account.', {
      code: 'COPILOT_AUTH_MODE_INVALID'
    })
  }
  const model = env.COPILOT_MODEL ?? 'auto'
  if (typeof model !== 'string' || !model.trim() || model !== model.trim() || /[\r\n]/.test(model)) {
    throw new CopilotError(503, 'COPILOT_MODEL must be a non-empty model identifier.', {
      code: 'COPILOT_MODEL_INVALID'
    })
  }
  const cliPath = env.COPILOT_CLI_PATH
  if (cliPath && !path.isAbsolute(cliPath)) {
    throw new CopilotError(503, 'COPILOT_CLI_PATH must be an absolute executable path.', {
      code: 'COPILOT_CLI_PATH_INVALID'
    })
  }
  return { model, cliPath }
}

function buildCliRuntimeEnv (env = process.env) {
  const runtimeEnv = Object.fromEntries(
    Object.entries(env).filter(([key, value]) => value !== undefined && !AUTH_ENV_KEYS.has(key))
  )
  runtimeEnv.COPILOT_TELEMETRY_DISABLED = 'true'
  return runtimeEnv
}

function createSdkClient (env, config) {
  const home = env.COPILOT_HOME || path.join(os.homedir(), '.copilot')
  const runtime = RuntimeConnection.forSpawnedStdio({
    ...(config.cliPath ? { path: config.cliPath } : {}),
    env: buildCliRuntimeEnv(env),
    baseDirectory: home,
    sessionIdleTimeoutSeconds: 30
  })
  return new CopilotSdkClient({
    runtime,
    mode: 'empty',
    github: { useLoggedInUser: true, telemetryEnabled: false },
    plugins: { builtinDirectories: [] },
    observability: { logLevel: 'error' }
  })
}

function providerError (error, { signal, timedOut = false } = {}) {
  if (error instanceof CopilotError) return error
  if (signal?.aborted) {
    return new CopilotError(499, 'Copilot generation was cancelled.', { code: 'COPILOT_CANCELLED' })
  }
  const description = `${error?.code ?? ''} ${error?.status ?? ''} ${error?.message ?? ''}`
  if (timedOut || /timed?\s*out|timeout|etimedout/i.test(description)) {
    return new CopilotError(503, 'Copilot generation timed out.', {
      code: 'COPILOT_TIMEOUT',
      retryable: true
    })
  }
  if (/\b401\b|\b403\b|unauthori[sz]ed|not authenticated|authentication required|login required/i.test(description)) {
    return new CopilotError(503, 'Copilot CLI authentication is unavailable. Sign in with the Copilot CLI and retry.', {
      code: 'COPILOT_AUTH_REQUIRED'
    })
  }
  if (/\b429\b|rate.?limit|resource_exhausted/i.test(description)) {
    return new CopilotError(429, 'Copilot rate limit reached. Try again later.', {
      code: 'COPILOT_RATE_LIMITED',
      retryable: true
    })
  }
  return new CopilotError(502, 'Copilot could not generate the requested content.', {
    code: 'COPILOT_REQUEST_FAILED'
  })
}

function textFromParts (parts) {
  if (!Array.isArray(parts) || !parts.length || parts.some(part => typeof part?.text !== 'string')) {
    throw new CopilotError(400, 'Copilot requests must contain text-only prompts.', {
      code: 'COPILOT_INVALID_REQUEST'
    })
  }
  return parts.map(part => part.text).join('')
}

function toCopilotMessage (request) {
  const systemMessage = textFromParts(request?.systemInstruction?.parts ?? [])
  if (!Array.isArray(request?.contents) || !request.contents.length) {
    throw new CopilotError(400, 'Copilot requests must include text content.', {
      code: 'COPILOT_INVALID_REQUEST'
    })
  }
  const prompt = request.contents.map(content => {
    if (content?.role !== 'user') {
      throw new CopilotError(400, 'Copilot requests support user text content only.', {
        code: 'COPILOT_INVALID_REQUEST'
      })
    }
    return textFromParts(content.parts)
  }).join('\n')
  const responseSchema = request.generationConfig?.responseSchema
  return {
    systemMessage,
    message: {
      prompt,
      ...(responseSchema ? { responseSchema: convertSchema(responseSchema) } : {})
    }
  }
}

function createSessionOptions (config, systemMessage) {
  return {
    sessionId: `exl-${randomUUID()}`,
    model: config.model,
    workingDirectory: process.cwd(),
    enableConfigDiscovery: false,
    systemMessage: { mode: 'replace', content: systemMessage },
    tools: { availableTools: [] },
    agents: { includedBuiltinAgents: [], definitions: [] },
    skills: { enabled: false, directories: [] },
    filesystem: { trackFileChanges: false, additionalDirectories: [] },
    instructions: { skipCustomInstructions: true, directories: [], onDemandDiscovery: false },
    hooks: { enableRepositoryHooks: false, enableHostHooks: false, directories: [] },
    mcp: { servers: {}, disabledServers: [] },
    plugins: { directories: [] },
    state: {
      memory: { enabled: false },
      enableCrossSessionStore: false,
      skipEmbeddingRetrieval: true,
      embeddingCacheStorage: 'in-memory',
      infiniteSessions: { enabled: false }
    },
    events: { streaming: true, includeSubAgentStreamingEvents: false },
    github: { telemetryEnabled: false }
  }
}

async function awaitWithTimeout (promise, signal, onTimeout) {
  if (signal?.aborted) throw providerError(new Error('aborted'), { signal })
  let timer
  let abortHandler
  const guards = [
    new Promise((resolve, reject) => {
      timer = setTimeout(() => {
        onTimeout?.()
        reject(new Error('Copilot operation timed out.'))
      }, REQUEST_TIMEOUT_MS)
    })
  ]
  if (signal) {
    guards.push(new Promise((resolve, reject) => {
      abortHandler = () => reject(new Error('aborted'))
      signal.addEventListener('abort', abortHandler, { once: true })
    }))
  }
  try {
    return await Promise.race([promise, ...guards])
  } finally {
    clearTimeout(timer)
    if (abortHandler) signal.removeEventListener('abort', abortHandler)
  }
}

async function openSession (env, config, systemMessage, createClient, signal) {
  const client = createClient(env, config)
  let session
  try {
    await awaitWithTimeout(client.start(), signal)
    session = await awaitWithTimeout(client.createSession(createSessionOptions(config, systemMessage)), signal)
    return { client, session }
  } catch (error) {
    try {
      await client.stop()
    } catch {
      throw new CopilotError(503, 'Copilot runtime startup and cleanup failed.', {
        code: 'COPILOT_RUNTIME_CLEANUP_FAILED'
      })
    }
    throw providerError(error, { signal, timedOut: /timed?\s*out|timeout/i.test(error?.message ?? '') })
  }
}

async function closeSession (client, session) {
  let failed = false
  if (session) {
    try {
      await client.deleteSession(session.sessionId)
    } catch {
      failed = true
    }
  }
  try {
    await client.stop()
  } catch {
    failed = true
  }
  if (failed) console.error('[copilot] session cleanup failed.')
  return failed
}

async function sendAndWait (session, message, signal) {
  let timedOut = false
  let abortPromise
  let abortError
  const abort = () => {
    if (!abortPromise) {
      abortPromise = session.abort().catch(error => { abortError = error })
    }
  }
  let abortHandler
  if (signal) {
    abortHandler = abort
    signal.addEventListener('abort', abortHandler, { once: true })
  }
  let result
  let failure
  try {
    result = await awaitWithTimeout(session.sendAndWait(message, REQUEST_TIMEOUT_MS), signal, () => {
      timedOut = true
      abort()
    })
  } catch (error) {
    failure = providerError(error, { signal, timedOut })
  } finally {
    if (abortHandler) signal.removeEventListener('abort', abortHandler)
    if (abortPromise) await abortPromise
  }
  if (abortError) {
    throw new CopilotError(503, 'Copilot could not abort the active request.', {
      code: 'COPILOT_ABORT_FAILED',
      retryable: timedOut
    })
  }
  if (failure) throw failure
  return result
}

function usageFromEvent (data) {
  const usage = {}
  for (const key of ['inputTokens', 'outputTokens', 'cacheReadTokens', 'cacheWriteTokens', 'cost', 'duration']) {
    if (Number.isFinite(data?.[key])) usage[key] = data[key]
  }
  if (typeof data?.model === 'string') usage.model = data.model
  return usage
}

function logUsage (usage) {
  console.info(`[copilot] usage ${JSON.stringify(usage)}`)
}

function createTextQueue () {
  const values = []
  let finished = false
  let failure
  let wake
  return {
    push (value) {
      values.push(value)
      wake?.()
      wake = undefined
    },
    close (error) {
      finished = true
      failure = error
      wake?.()
      wake = undefined
    },
    async * [Symbol.asyncIterator] () {
      while (true) {
        if (values.length) {
          yield values.shift()
        } else if (finished) {
          if (failure) throw failure
          return
        } else {
          await new Promise(resolve => { wake = resolve })
        }
      }
    }
  }
}

function createCopilotClient ({
  env = process.env,
  onUsage = logUsage,
  createRuntimeClient = createRuntimeClientDefault
} = {}) {
  const config = getCopilotConfig(env)

  async function generateContent (request, { signal } = {}) {
    const { systemMessage, message } = toCopilotMessage(request)
    const { client, session } = await openSession(env, config, systemMessage, createRuntimeClient, signal)
    let result
    let failure
    let text
    let usageFailure
    const unsubscribeUsage = onUsage ? session.on('assistant.usage', event => {
      try {
        onUsage(usageFromEvent(event.data))
      } catch (error) {
        usageFailure = error
      }
    }) : undefined
    try {
      result = await sendAndWait(session, message, signal)
      if (usageFailure) {
        throw new CopilotError(502, 'Copilot usage data could not be processed.', {
          code: 'COPILOT_USAGE_FAILED'
        })
      }
      text = result?.data?.content
      if (typeof text !== 'string' || !text.trim()) {
        throw new CopilotError(502, 'Copilot returned no content.', { code: 'COPILOT_EMPTY_RESPONSE' })
      }
    } catch (error) {
      failure = providerError(error, { signal })
    } finally {
      unsubscribeUsage?.()
      const cleanupFailed = await closeSession(client, session)
      if (cleanupFailed && !failure) {
        failure = new CopilotError(503, 'Copilot session cleanup failed.', {
          code: 'COPILOT_SESSION_CLEANUP_FAILED'
        })
      }
      if (cleanupFailed && failure) failure.cleanupFailed = true
    }
    if (failure) throw failure
    return text
  }

  async function * streamContent (request, { signal } = {}) {
    const { systemMessage, message } = toCopilotMessage(request)
    const { client, session } = await openSession(env, config, systemMessage, createRuntimeClient, signal)
    const queue = createTextQueue()
    let deltaCount = 0
    let failure
    let completed = false
    let turnFinished = false
    let usageFailure
    const unsubscribe = [
      session.on('assistant.message_delta', event => {
        const text = event.data?.deltaContent
        if (typeof text === 'string' && text) {
          deltaCount += 1
          queue.push(text)
        }
      }),
      session.on('assistant.usage', event => {
        if (!onUsage) return
        try {
          onUsage(usageFromEvent(event.data))
        } catch (error) {
          usageFailure = error
        }
      })
    ]
    const turn = sendAndWait(session, message, signal).then(result => {
      if (usageFailure) throw new CopilotError(502, 'Copilot usage data could not be processed.', {
        code: 'COPILOT_USAGE_FAILED'
      })
      const finalText = result?.data?.content
      if (!deltaCount && typeof finalText === 'string' && finalText) queue.push(finalText)
      if (!deltaCount && (typeof finalText !== 'string' || !finalText.trim())) {
        throw new CopilotError(502, 'Copilot returned no content.', { code: 'COPILOT_EMPTY_RESPONSE' })
      }
    }).then(() => queue.close()).catch(error => queue.close(providerError(error, { signal })))
      .finally(() => { turnFinished = true })
    try {
      for await (const text of queue) yield text
      await turn
      completed = true
    } catch (error) {
      failure = providerError(error, { signal })
    } finally {
      unsubscribe.forEach(remove => remove())
      if (!completed && !turnFinished) {
        try {
          await session.abort()
        } catch {
          if (!failure) failure = new CopilotError(503, 'Copilot cancellation failed.', {
            code: 'COPILOT_CANCELLATION_FAILED'
          })
          else failure.cancellationFailed = true
          console.error('[copilot] session cancellation failed.')
        }
      }
      const cleanupFailed = await closeSession(client, session)
      if (cleanupFailed && !failure) {
        failure = new CopilotError(503, 'Copilot session cleanup failed.', {
          code: 'COPILOT_SESSION_CLEANUP_FAILED'
        })
      }
      if (cleanupFailed && failure) failure.cleanupFailed = true
    }
    if (failure) throw failure
  }

  return { generateContent, streamContent }
}

const createRuntimeClientDefault = createSdkClient

async function listCopilotModels ({ env = process.env, createClient = createRuntimeClientDefault } = {}) {
  const config = getCopilotConfig(env)
  const client = createClient(env, config)
  let models
  let failure
  try {
    await awaitWithTimeout(client.start())
    models = await awaitWithTimeout(client.listModels())
  } catch (error) {
    failure = providerError(error, { timedOut: /timed?\s*out|timeout/i.test(error?.message ?? '') })
  }
  try {
    await client.stop()
  } catch {
    if (!failure) failure = new CopilotError(503, 'Copilot model discovery cleanup failed.', {
      code: 'COPILOT_RUNTIME_CLEANUP_FAILED'
    })
    else failure.cleanupFailed = true
  }
  if (failure) throw failure
  return models
}

module.exports = {
  CopilotError,
  AUTH_ENV_KEYS,
  buildCliRuntimeEnv,
  createCopilotClient,
  createSessionOptions,
  getCopilotConfig,
  listCopilotModels,
  providerError,
  toCopilotMessage
}
