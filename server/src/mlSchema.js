const { z } = require('zod')

/**
 * Strict mirror of the ml-service response contract:
 *   { prediction, confidence, probabilities, heatmap, isMock }
 * Values are 0..1; heatmap is a base64 PNG string or null.
 */
const predictionSchema = z.object({
  prediction: z.string().min(1),
  confidence: z.number().min(0).max(1),
  probabilities: z.record(z.string(), z.number().min(0).max(1)),
  heatmap: z.string().nullable().default(null),
  isMock: z.boolean().default(false),
})

module.exports = { predictionSchema }
