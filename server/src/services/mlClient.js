const fs = require('fs')
const { env } = require('../config/env')
const { AppError } = require('../middleware/AppError')
const { predictionSchema } = require('../mlSchema')

/**
 * Forward the uploaded X-ray to the Python ML service.
 *
 * Uses Node 18+ global fetch with FormData/Blob — no extra dependency, and the
 * multipart body matches what FastAPI's UploadFile expects.
 */
async function predict(filePath, mimeType, originalName) {
  if (!env.ML_ENABLED) {
    throw new AppError('The screening service is disabled on this server.', 503)
  }

  const buffer = fs.readFileSync(filePath)
  const endpoint = `${env.ML_SERVICE_URL.replace(/\/+$/, '')}/predict`

  const form = new FormData()
  form.append('file', new Blob([buffer], { type: mimeType }), originalName || 'xray.jpg')

  let res
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(150000),
    })
  } catch (err) {
    if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
      throw new AppError('The screening service timed out. Please try again.', 504)
    }
    throw new AppError('The screening service is unreachable.', 503)
  }

  let payload = null
  try {
    payload = await res.json()
  } catch {
    payload = null
  }

  if (!res.ok) {
    const message = payload?.detail || payload?.message || 'The model could not process this image.'
    throw new AppError(String(message), res.status === 400 ? 400 : 502)
  }

  const parsed = predictionSchema.safeParse(payload)
  if (!parsed.success) {
    throw new AppError('The screening service returned an unexpected response.', 502)
  }

  return parsed.data
}

module.exports = { predict }
