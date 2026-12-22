const express = require('express')
const cors = require('cors')
const helmet = require('helmet')
const { corsOrigins } = require('./config/env')
const { errorHandler, notFoundHandler } = require('./middleware/error')
const { requestLogger } = require('./utils/logger')

const authRoutes = require('./routes/auth')
const scanRoutes = require('./routes/scans')
const statsRoutes = require('./routes/stats')

/**
 * Build the Express app WITHOUT listening, so tests can drive it directly
 * with supertest and no port is opened.
 */
function createApp() {
  const app = express()

  // Security headers. `crossOriginResourcePolicy: false` lets the browser
  // accept the /image and /report blobs fetched cross-origin with a token.
  app.use(
    helmet({
      crossOriginResourcePolicy: false,
      contentSecurityPolicy: false, // API only; the client serves its own HTML
    }),
  )

  app.use(
    cors({
      origin(origin, cb) {
        // No Origin (curl, server-to-server) or an allowlisted browser origin.
        if (!origin || corsOrigins.includes(origin)) return cb(null, true)
        return cb(new Error('Not allowed by CORS'))
      },
      credentials: false,
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'Accept'],
      maxAge: 600,
    }),
  )

  app.use(express.json({ limit: '1mb' }))
  app.use(express.urlencoded({ extended: true, limit: '1mb' }))
  app.use(requestLogger)

  // Liveness probe — deliberately unauthenticated and rate-limit free.
  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok', uptime: Math.round(process.uptime()) })
  })

  app.use('/api/auth', authRoutes)
  app.use('/api/scans', scanRoutes)
  app.use('/api/stats', statsRoutes)

  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}

module.exports = { createApp }
