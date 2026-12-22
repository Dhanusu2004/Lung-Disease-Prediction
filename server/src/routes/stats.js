const express = require('express')
const { requireAuth } = require('../middleware/auth')
const { asyncHandler } = require('../utils/asyncHandler')
const Scan = require('../models/Scan')

const router = express.Router()

/**
 * GET /api/stats
 * Shape consumed by Dashboard.jsx normalizeStats():
 *   { totalScans, byClass: { <className>: count }, recent: [scan, ...] }
 */
router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.user._id

    const [totalScans, grouped, recent] = await Promise.all([
      Scan.countDocuments({ user: userId }),
      Scan.aggregate([
        { $match: { user: userId } },
        { $group: { _id: '$prediction', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      Scan.find({ user: userId }).sort({ createdAt: -1 }).limit(5),
    ])

    const byClass = {}
    grouped.forEach((g) => {
      byClass[g._id || 'Unknown'] = g.count
    })

    res.status(200).json({ totalScans, byClass, recent })
  }),
)

module.exports = router
