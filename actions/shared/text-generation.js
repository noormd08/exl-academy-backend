const gemini = require('./gemini')
const { TextGenerationError } = require('./text-generation-error')

function getTextGenerationConfig (env = process.env) {
  const provider = env.LLM_PROVIDER ?? 'gemini'
  if (!['gemini', 'copilot', 'ollama'].includes(provider)) {
    throw new TextGenerationError('unknown', 503, 'LLM_PROVIDER must be "gemini", "copilot", or "ollama".', {
      code: 'LLM_PROVIDER_INVALID'
    })
  }
  const model = provider === 'copilot'
    ? env.COPILOT_MODEL ?? 'auto'
    : provider === 'ollama' ? env.OLLAMA_MODEL ?? require('./ollama').DEFAULT_MODEL
      : env.GEMINI_MODEL ?? 'gemini-3.5-flash-lite'
  return { provider, model }
}

function createTextGenerationClient ({
  env = process.env,
  geminiOptions,
  createGeminiClient = gemini.createGeminiClient,
  createCopilotClient,
  createOllamaClient,
  onUsage
} = {}) {
  const { provider } = getTextGenerationConfig(env)
  if (provider === 'copilot') {
    return (createCopilotClient ?? require('./copilot').createCopilotClient)({ env, onUsage })
  }
  if (provider === 'ollama') {
    return (createOllamaClient ?? require('./ollama').createOllamaClient)({ env })
  }
  return createGeminiClient(geminiOptions)
}

module.exports = { createTextGenerationClient, getTextGenerationConfig }
