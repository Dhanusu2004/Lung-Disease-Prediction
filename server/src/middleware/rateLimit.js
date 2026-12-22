const rateLimit = require('express-rate-limit')
const { env, isTest } = require('../config/env')

/**
 * Login brute-force protection, keyed per IP.
 * The client surfaces `message`, so the payload stays a plain string.
 */
const loginLimiter = rateLimit({
  windowMs: env.LOGIN_RATE_WINDOW * 1000,
  limit: env.LOGIN_RATE_LIMIT,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => isTest, // tests must not trip the limiter
  message: { message: 'Too many sign-in attempts. Please wait a few minutes and try again.' },
  handler(_req, res) {
    res.status(429).json({ message: 'Too many sign-in attempts. Please wait a few minutes and try again.' })
  },
})

module.exports = { loginLimiter }
