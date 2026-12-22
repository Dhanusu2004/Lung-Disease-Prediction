/**
 * Real file-type detection from magic bytes.
 * The client validates extension and size, but those are trivially spoofed —
 * we check the actual header before anything touches disk or the model.
 */

const JPEG_MAGIC = [0xff, 0xd8, 0xff]
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

function startsWith(buffer, bytes) {
  if (!buffer || buffer.length < bytes.length) return false
  return bytes.every((b, i) => buffer[i] === b)
}

/** Returns 'image/jpeg' | 'image/png' | null. */
function detectImageType(buffer) {
  if (startsWith(buffer, PNG_MAGIC)) return 'image/png'
  if (startsWith(buffer, JPEG_MAGIC)) return 'image/jpeg'
  return null
}

const ALLOWED_TYPES = ['image/jpeg', 'image/png']

/** True when the buffer is a real JPEG or PNG. */
function isAllowedImage(buffer) {
  return ALLOWED_TYPES.includes(detectImageType(buffer))
}

module.exports = { detectImageType, isAllowedImage, ALLOWED_TYPES }
