/** Application error carrying an HTTP status. */
class AppError extends Error {
  constructor(message, status = 500, details) {
    super(message)
    this.status = status
    this.details = details
    this.isOperational = true
    Error.captureStackTrace(this, this.constructor)
  }
}

const notFound = (msg = 'That record could not be found.') => new AppError(msg, 404)

module.exports = { AppError, notFound }
