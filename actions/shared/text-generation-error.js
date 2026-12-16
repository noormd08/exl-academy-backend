class TextGenerationError extends Error {
  constructor (provider, status, message, { code, retryable = false } = {}) {
    super(message)
    this.name = 'TextGenerationError'
    this.provider = provider
    this.status = status
    this.code = code
    this.retryable = retryable
  }
}

module.exports = { TextGenerationError }
