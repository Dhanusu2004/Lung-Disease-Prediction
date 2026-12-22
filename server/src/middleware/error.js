const { AppError } = require('./AppError')
const { isTest } = require('../config/env')

/** 404 for unmatched routes. */
function notFoundHandler(req, _res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.path}`, 404))
}

/**
 * Central error handler. Every error leaves the API as `{ message, details? }`
 * because that is exactly what client/src/api/helpers.js reads.
 */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  let status = err.status || err.statusCode || 500
  let message = err.message || 'Something went wrong. Please try again.'
  let details = err.details

  // Mongoose duplicate key (unique email)
  if (err.code === 11000) {
    status = 409
    message = 'That email is already registered.'
    details = Object.keys(err.keyValue || {}).map((k) => ({ path: k, message: 'Already in use' }))
  }

  // Mongoose validation
  if (err.name === 'ValidationError' && err.errors) {
    status = 400
    details = Object.values(err.errors).map((e) => ({ path: e.path, message: e.message }))
    message = details.map((d) => d.message).join(', ')
  }

  // Malformed ObjectId in the URL
  if (err.name === 'CastError') {
    status = 400
    message = 'Invalid identifier.'
  }

  // Multer upload failures
  if (err.name === 'MulterError') {
    status = 400
    message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Image is too large. The maximum is 10 MB.'
        : `Upload failed: ${err.message}`
  }

  if (status >= 500 && !isTest) {
    // eslint-disable-next-line no-console
    console.error(`[error] ${req.method} ${req.originalUrl}`, err)
  }

  const body = { message }
  if (details && details.length) body.details = details

  res.status(status).json(body)
}

module.exports = { errorHandler, notFoundHandler }
