const { AppError } = require('./AppError')

/**
 * Validate `req.body` with a Zod schema, replacing it with the parsed value.
 * The client reads `error.response.data.message`, so we always put a readable
 * string there and attach the structured issues under `details`.
 */
const validateBody = (schema) => (req, _res, next) => {
  const result = schema.safeParse(req.body ?? {})

  if (!result.success) {
    const issues = result.error.issues.map((i) => ({
      path: i.path.join('.'),
      message: i.message,
    }))
    const message = issues.map((i) => i.message).join(', ')
    return next(new AppError(message || 'Invalid request.', 400, issues))
  }

  req.body = result.data
  return next()
}

/** Validate query params (coerced) into `req.query`. */
const validateQuery = (schema) => (req, _res, next) => {
  const result = schema.safeParse(req.query ?? {})

  if (!result.success) {
    const issues = result.error.issues.map((i) => ({
      path: i.path.join('.'),
      message: i.message,
    }))
    const message = issues.map((i) => i.message).join(', ')
    return next(new AppError(message || 'Invalid query.', 400, issues))
  }

  req.query = result.data
  return next()
}

module.exports = { validateBody, validateQuery }
