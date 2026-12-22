const http = require('http')
const path = require('path')
const fs = require('fs')
const mongoose = require('mongoose')
const { MongoMemoryServer } = require('mongodb-memory-server')
const request = require('supertest')

const { env } = require('../src/config/env')
const { createApp } = require('../src/app')

/** 1x1 red PNG — real bytes, passes magic-byte validation. */
const PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

/** Minimal JPEG: SOI + JFIF APP0 + EOI. Enough to satisfy the magic-byte check. */
const JPEG_BUFFER = Buffer.from(
  'ffd8ffe000104a46494600010100000100010000ffd9',
  'hex',
)

/** Garbage that is NOT an image, even if the client claims image/png. */
const NOT_AN_IMAGE = Buffer.from('this is definitely not an image, just plain text bytes')

const state = { mongo: null, app: null, ml: null, mlMode: 'ok' }

/**
 * In-process stub of the Python ML service, so POST /api/scans exercises the
 * real mlClient fetch path instead of a jest mock.
 */
function startStubMlService() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      if (req.method !== 'POST' || !req.url.endsWith('/predict')) {
        res.writeHead(404, { 'Content-Type': 'application/json' })
        return res.end(JSON.stringify({ detail: 'not found' }))
      }

      // Drain the multipart body.
      req.on('data', () => {})
      req.on('end', () => {
        res.setHeader('Content-Type', 'application/json')

        if (state.mlMode === 'error') {
          res.writeHead(503, { 'Content-Type': 'application/json' })
          return res.end(JSON.stringify({ detail: 'Model weights are not available.' }))
        }
        if (state.mlMode === 'bad-shape') {
          return res.end(JSON.stringify({ prediction: 'Pneumonia' })) // missing fields
        }
        if (state.mlMode === 'timeout') {
          return // never respond; client hits its own timeout
        }

        const response =
          state.mlMode === 'mock'
            ? {
                prediction: 'Pneumonia',
                confidence: 0.91,
                probabilities: { Normal: 0.09, Pneumonia: 0.91 },
                heatmap: PNG_BUFFER.toString('base64'),
                isMock: true,
              }
            : {
                prediction: 'Normal',
                confidence: 0.87,
                probabilities: { Normal: 0.87, Pneumonia: 0.13 },
                heatmap: null,
                isMock: false,
              }

        res.writeHead(200)
        return res.end(JSON.stringify(response))
      })
    })

    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      // env is read at call time inside mlClient, so this is safe.
      env.ML_SERVICE_URL = `http://127.0.0.1:${port}`
      state.ml = server
      resolve(server)
    })
  })
}

async function boot() {
  if (state.app) return state.app

  state.mongo = await MongoMemoryServer.create()
  process.env.MONGO_URI = state.mongo.getUri('lung-disease-prediction-test')
  await mongoose.connect(process.env.MONGO_URI)

  await startStubMlService()

  state.app = createApp()
  return state.app
}

async function shutdown() {
  await mongoose.connection.close().catch(() => {})
  if (state.mongo) await state.mongo.stop().catch(() => {})
  if (state.ml) await new Promise((r) => state.ml.close(r))
  state.app = null
  state.mongo = null
  state.ml = null
}

function setMlMode(mode) {
  state.mlMode = mode
}

function app() {
  if (!state.app) throw new Error('Call boot() in beforeAll first.')
  return state.app
}

async function registerUser(overrides = {}) {
  const payload = {
    name: 'Dr Ada Lovelace',
    email: `ada-${Math.random().toString(36).slice(2, 10)}@example.com`,
    password: 'secret123',
    ...overrides,
  }
  const res = await request(app()).post('/api/auth/register').send(payload)
  if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`)
  return { ...payload, body: res.body, token: res.body.token, user: res.body.user }
}

async function loginUser(email, password) {
  return request(app()).post('/api/auth/login').send({ email, password })
}

/** POST a scan and return the response. */
async function createScan(token, overrides = {}) {
  const fields = {
    patientName: 'Grace Liu',
    age: '52',
    gender: 'Female',
    symptoms: 'Dry cough',
    smokingHistory: 'Former smoker',
    ...overrides.fields,
  }

  let req = request(app()).post('/api/scans').set('Authorization', `Bearer ${token}`)

  const image = overrides.image ?? { buffer: PNG_BUFFER, filename: 'xray.png', contentType: 'image/png' }
  req = req.attach('image', image.buffer, { filename: image.filename, contentType: image.contentType })

  Object.entries(fields).forEach(([k, v]) => {
    if (v !== undefined && v !== null) req = req.field(k, String(v))
  })

  if (overrides.rawFields) {
    Object.entries(overrides.rawFields).forEach(([k, v]) => req = req.field(k, v))
  }

  return req
}

function cleanUploads() {
  const dir = env.UPLOAD_DIR
  if (!fs.existsSync(dir)) return
  fs.readdirSync(dir).forEach((f) => {
    try {
      fs.unlinkSync(path.join(dir, f))
    } catch {
      /* ignore */
    }
  })
}

module.exports = {
  boot,
  shutdown,
  app,
  registerUser,
  loginUser,
  createScan,
  setMlMode,
  cleanUploads,
  PNG_BUFFER,
  JPEG_BUFFER,
  NOT_AN_IMAGE,
}
