const express = require('express')
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const multer = require('multer')
const { env } = require('../config/env')
const { AppError, notFound } = require('../middleware/AppError')
const { requireAuth } = require('../middleware/auth')
const { validateBody, validateQuery } = require('../middleware/validate')
const { listScansSchema } = require('../schemas')
const { asyncHandler } = require('../utils/asyncHandler')
const { detectImageType } = require('../utils/imageType')
const { predict } = require('../services/mlClient')
const { buildReport } = require('../services/report')
const Scan = require('../models/Scan')

const router = express.Router()

const MAX_BYTES = 10 * 1024 * 1024 // 10 MB

// Files land in a non-public folder with unguessable names; nothing serves
// this directory statically — images only leave the API through /image.
fs.mkdirSync(env.UPLOAD_DIR, { recursive: true })

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, env.UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase()
    const safeExt = ext === '.png' ? '.png' : ext === '.jpg' || ext === '.jpeg' ? '.jpg' : '.jpg'
    cb(null, `${Date.now()}-${crypto.randomUUID()}${safeExt}`)
  },
})

const upload = multer({
  storage,
  limits: { fileSize: MAX_BYTES, files: 1 },
  fileFilter(_req, file, cb) {
    const declared = String(file.mimetype || '').toLowerCase()
    if (declared !== 'image/jpeg' && declared !== 'image/png') {
      return cb(new AppError('Only JPG or PNG images are supported.', 400))
    }
    return cb(null, true)
  },
})

/** Multer puts the file on disk; we then verify the real magic bytes. */
function verifyStoredFile(file) {
  if (!file) throw new AppError('An X-ray image is required.', 400)

  const fd = fs.openSync(file.path, 'r')
  try {
    const header = Buffer.alloc(8)
    fs.readSync(fd, header, 0, 8, 0)
    const type = detectImageType(header)
    if (!type) {
      throw new AppError('That file is not a real JPG or PNG image.', 400)
    }
    if (type !== file.mimetype) {
      throw new AppError('The image type does not match its file content.', 400)
    }
  } finally {
    fs.closeSync(fd)
  }

  if (file.size <= 0) throw new AppError('That file appears to be empty.', 400)
}

function removeFile(filePath) {
  if (!filePath) return
  fs.promises.unlink(filePath).catch(() => {})
}

/** Scope every lookup to the requesting user. */
async function findOwnScan(id, userId) {
  if (!/^[0-9a-fA-F]{24}$/.test(String(id))) throw notFound()
  const scan = await Scan.findOne({ _id: id, user: userId })
  // 404 for both "does not exist" and "belongs to someone else" so scan IDs
  // cannot be probed across accounts.
  if (!scan) throw notFound()
  return scan
}

/**
 * POST /api/scans  (multipart: image, patientName, age, gender, symptoms, smokingHistory)
 * 201 -> bare scan object; the client reads res.data._id
 */
router.post(
  '/',
  requireAuth,
  upload.single('image'),
  asyncHandler(async (req, res) => {
    const file = req.file
    let scan = null

    try {
      verifyStoredFile(file)

      const { patientName, age, gender, symptoms, smokingHistory } = req.body ?? {}
      if (!patientName || !age || !gender || !smokingHistory) {
        throw new AppError('Patient name, age, gender and smoking history are required.', 400)
      }

      const numericAge = Number(age)
      if (!Number.isInteger(numericAge) || numericAge < 0 || numericAge > 130) {
        throw new AppError('Age must be a whole number between 0 and 130.', 400)
      }

      const result = await predict(file.path, file.mimetype, file.originalname)

      scan = await Scan.create({
        user: req.user._id,
        patientName: String(patientName).trim(),
        age: numericAge,
        gender: String(gender).trim(),
        symptoms: String(symptoms ?? '').trim(),
        smokingHistory: String(smokingHistory).trim(),
        prediction: result.prediction,
        confidence: result.confidence,
        probabilities: result.probabilities,
        heatmap: result.heatmap ?? null,
        isMock: Boolean(result.isMock),
        imagePath: path.basename(file.path),
        imageMimeType: file.mimetype,
        imageSize: file.size,
      })

      // 201 + bare object: NewScan.jsx reads res.data._id
      res.status(201).json(scan.toJSON())
    } catch (err) {
      // Never leave an orphaned upload behind when the request fails.
      if (file?.path) removeFile(file.path)
      if (scan?._id) {
        await Scan.deleteOne({ _id: scan._id }).catch(() => {})
      }
      throw err
    }
  }),
)

/**
 * GET /api/scans?page&limit&search&result&from&to
 * 200 -> { scans, total, page, limit }  (client's extractList looks for `scans`)
 */
router.get(
  '/',
  requireAuth,
  validateQuery(listScansSchema),
  asyncHandler(async (req, res) => {
    const { page, limit, search, result, from, to } = req.query

    const filter = { user: req.user._id }

    if (search) {
      // Escape user input so it is treated literally in the regex.
      const safe = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      filter.patientName = { $regex: safe, $options: 'i' }
    }
    if (result) filter.prediction = result
    if (from || to) {
      filter.createdAt = {}
      if (from) filter.createdAt.$gte = new Date(`${from}T00:00:00.000Z`)
      if (to) filter.createdAt.$lte = new Date(`${to}T23:59:59.999Z`)
    }

    const [items, total] = await Promise.all([
      Scan.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      Scan.countDocuments(filter),
    ])

    res.status(200).json({ scans: items, total, page, limit })
  }),
)

/** GET /api/scans/:id -> bare scan object */
router.get(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const scan = await findOwnScan(req.params.id, req.user._id)
    res.status(200).json(scan.toJSON())
  }),
)

/** GET /api/scans/:id/image -> image bytes with the right content-type */
router.get(
  '/:id/image',
  requireAuth,
  asyncHandler(async (req, res) => {
    const scan = await findOwnScan(req.params.id, req.user._id)
    const filePath = path.join(env.UPLOAD_DIR, scan.imagePath)

    if (!fs.existsSync(filePath)) throw notFound('The stored image is no longer available.')

    res.setHeader('Content-Type', scan.imageMimeType)
    res.setHeader('Cache-Control', 'private, max-age=0, no-store')
    res.setHeader('Content-Disposition', `inline; filename="xray.${scan.imageMimeType === 'image/png' ? 'png' : 'jpg'}"`)

    const stream = fs.createReadStream(filePath)
    stream.on('error', () => {
      if (!res.headersSent) res.status(500).json({ message: 'Could not read the image.' })
      res.end()
    })
    stream.pipe(res)
  }),
)

/** GET /api/scans/:id/report -> generated PDF */
router.get(
  '/:id/report',
  requireAuth,
  asyncHandler(async (req, res) => {
    const scan = await findOwnScan(req.params.id, req.user._id)
    const pdf = await buildReport(scan.toJSON(), req.user)

    const safeName = String(scan.patientName || 'scan').replace(/[^\w-]+/g, '-').slice(0, 40)
    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader('Content-Length', pdf.length)
    res.setHeader('Cache-Control', 'private, max-age=0, no-store')
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}-${scan._id}-report.pdf"`)

    res.status(200).end(pdf)
  }),
)

/** DELETE /api/scans/:id -> removes the scan, its image and its report */
router.delete(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const scan = await findOwnScan(req.params.id, req.user._id)
    await scan.deleteOne()
    removeFile(path.join(env.UPLOAD_DIR, scan.imagePath))
    res.status(200).json({ message: 'Scan deleted.' })
  }),
)

module.exports = router
