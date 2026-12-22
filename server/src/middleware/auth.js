const jwt = require('jsonwebtoken')
const { env } = require('../config/env')
const { AppError } = require('./AppError')
const User = require('../models/User')
const { asyncHandler } = require('../utils/asyncHandler')

/** Require a valid `Authorization: Bearer <jwt>` header. */
const requireAuth = asyncHandler(async (req, _res, next) => {
  const header = req.headers.authorization || ''
  const [scheme, token] = header.split(' ')

  if (!token || scheme?.toLowerCase() !== 'bearer') {
    throw new AppError('Authentication required.', 401)
  }

  let payload
  try {
    payload = jwt.verify(token, env.JWT_SECRET)
  } catch (err) {
    // Expired vs malformed both mean "not authenticated" to the client,
    // which clears the token and returns to /login.
    throw new AppError(
      err?.name === 'TokenExpiredError' ? 'Your session has expired. Please sign in again.' : 'Invalid session.',
      401,
    )
  }

  const user = await User.findById(payload.sub)
  if (!user) throw new AppError('Your account no longer exists.', 401)

  req.user = user
  next()
})

module.exports = { requireAuth }
