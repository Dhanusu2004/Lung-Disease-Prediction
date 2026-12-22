const mongoose = require('mongoose')

/**
 * One screening. `heatmap` holds a base64 PNG (no data: prefix) exactly as the
 * client expects — Result.jsx wraps it in `data:image/png;base64,` itself.
 * The uploaded file lives OUTSIDE any public folder; only its path is stored.
 */
const scanSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    patientName: {
      type: String,
      required: [true, 'Patient name is required'],
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    age: {
      type: Number,
      required: [true, 'Age is required'],
      min: [0, 'Age must be between 0 and 130'],
      max: [130, 'Age must be between 0 and 130'],
    },
    gender: {
      type: String,
      required: [true, 'Gender is required'],
      trim: true,
      maxlength: 40,
    },
    symptoms: {
      type: String,
      default: '',
      trim: true,
      maxlength: 1000,
    },
    smokingHistory: {
      type: String,
      required: [true, 'Smoking history is required'],
      trim: true,
      maxlength: 60,
    },

    // --- Model output ---
    prediction: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    confidence: {
      type: Number,
      required: true,
      min: 0,
      max: 1,
    },
    probabilities: {
      type: Map,
      of: Number,
      default: {},
    },
    heatmap: {
      type: String,
      default: null, // base64 PNG, or null when the model returned none
    },
    isMock: {
      type: Boolean,
      default: false,
      index: true,
    },

    // Non-public storage location, relative to UPLOAD_DIR.
    imagePath: {
      type: String,
      required: true,
    },
    imageMimeType: {
      type: String,
      required: true,
      enum: ['image/jpeg', 'image/png'],
    },
    imageSize: {
      type: Number,
      required: true,
      min: 1,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.imagePath
        delete ret.imageMimeType
        delete ret.imageSize
        delete ret.user
        delete ret.__v
        // Map -> plain object so probabilities round-trips as { className: n }.
        if (ret.probabilities && typeof ret.probabilities.toJSON === 'function') {
          ret.probabilities = ret.probabilities.toJSON()
        }
        return ret
      },
    },
  },
)

// Compound index supporting the History list (scoped per user, newest first).
scanSchema.index({ user: 1, createdAt: -1 })
scanSchema.index({ user: 1, prediction: 1 })

module.exports = mongoose.models.Scan || mongoose.model('Scan', scanSchema)
