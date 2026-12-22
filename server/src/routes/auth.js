const express = require('express')
const jwt = require('jsonwebtoken')
const { env } = require('../config/env')
const { AppError } = require('../middleware/AppError')
const { requireAuth } = require('../middleware/auth')
const { loginLimiter } = require('../middleware/rateLimit')
const { validateBody } = require('../middleware/validate')
const { registerSchema, loginSchema, updateMeSchema } = require('../schemas')
const { asyncHandler } = require('../utils/asyncHandler')
const User = require('../models/User')

const router = express.Router()

function signToken(userId) {
  return jwt.sign({}, env.JWT_SECRET, { subject: String(userId), expiresIn: env.JWT_EXPIRES_IN })
}

/** The client reads `token` + `user` directly off the body. */
function sessionPayload(user) {
  return { token: signToken(user._id), user: user.toSafeObject() }
}

/**
 * POST /api/auth/register { name, email, password }
 * 201 -> { token, user }
 */
router.post(
  '/register',
  validateBody(registerSchema),
  asyncHandler(async (req, res) => {
    const { name, email, password } = req.body

    const existing = await User.findOne({ email: email.toLowerCase() })
    if (existing) throw new AppError('That email is already registered.', 409)

    const user = await User.create({ name, email, password })
    res.status(201).json(sessionPayload(user))
  }),
)

/**
 * POST /api/auth/login { email, password }
 * 200 -> { token, user } | 401 -> { message }
 * Rate limited: see middleware/rateLimit.js
 */
router.post(
  '/login',
  loginLimiter,
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body

    // select('+password') — the field is select:false on the schema.
    const user = await User.findOne({ email: email.toLowerCase() }).select('+password')
    // Same message for unknown email and wrong password: no account enumeration.
    const valid = user ? await user.comparePassword(password) : false
    if (!user || !valid) throw new AppError('Invalid email or password.', 401)

    res.status(200).json(sessionPayload(user))
  }),
)

/** GET /api/auth/me -> bare user object (client's unwrap() must not see a `data` key) */
router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    res.status(200).json(req.user.toSafeObject())
  }),
)

/** PUT /api/auth/me { name?, email?, password? } -> updated user */
router.put(
  '/me',
  requireAuth,
  validateBody(updateMeSchema),
  asyncHandler(async (req, res) => {
    const user = req.user
    const { name, email, password } = req.body

    if (name !== undefined) user.name = name
    if (email !== undefined) {
      const clash = await User.findOne({ email: email.toLowerCase(), _id: { $ne: user._id } })
      if (clash) throw new AppError('That email is already registered.', 409)
      user.email = email
    }
    if (password) user.password = password // pre-save hook hashes it

    await user.save()
    res.status(200).json(user.toSafeObject())
  }),
)

module.exports = router
