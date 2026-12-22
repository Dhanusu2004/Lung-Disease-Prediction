/**
 * Response-shaping helpers. The backend may wrap payloads in `{ data: ... }`
 * or return them bare, and list endpoints may use different key names.
 * Everything here is defensive so the UI never crashes on an unexpected shape.
 */

/** Unwrap `{ data: X }` if present, otherwise return the payload as-is. */
export function unwrap(res) {
  const payload = res?.data
  if (payload && typeof payload === 'object' && payload.data !== undefined) {
    return payload.data
  }
  return payload ?? {}
}

/** Pull an array out of a list response regardless of its key. */
export function extractList(payload) {
  if (Array.isArray(payload)) return payload
  if (!payload || typeof payload !== 'object') return []

  const candidates = [
    payload.scans,
    payload.items,
    payload.results,
    payload.docs,
    payload.data,
    payload.rows,
  ]

  for (const candidate of candidates) {
    if (Array.isArray(candidate)) return candidate
    if (candidate && typeof candidate === 'object') {
      const nested = extractList(candidate)
      if (nested.length) return nested
    }
  }
  return []
}

function firstNumber(payload, keys) {
  if (!payload || typeof payload !== 'object') return undefined
  for (const key of keys) {
    const value = payload[key]
    if (typeof value === 'number' && Number.isFinite(value)) return value
    if (value && typeof value === 'object') {
      const nested = firstNumber(value, keys)
      if (nested !== undefined) return nested
    }
  }
  return undefined
}

/** Total record count from a paginated response, with a fallback. */
export function extractTotal(payload, fallback = 0) {
  return (
    firstNumber(payload, ['total', 'totalCount', 'count', 'totalResults', 'totalItems']) ?? fallback
  )
}

/** Current page from a paginated response, with a fallback. */
export function extractPage(payload, fallback = 1) {
  return firstNumber(payload, ['page', 'currentPage', 'pageNumber']) ?? fallback
}

/** Page size from a paginated response, with a fallback. */
export function extractLimit(payload, fallback = 10) {
  return firstNumber(payload, ['limit', 'pageSize', 'perPage']) ?? fallback
}

/** Build a friendly message from an axios error. */
export function getErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (!error) return fallback

  const data = error.response?.data
  const message = data?.message ?? data?.error ?? data?.msg ?? data?.detail

  if (typeof message === 'string' && message.trim()) return message.trim()
  if (Array.isArray(message)) {
    const parts = message
      .map((m) => (typeof m === 'string' ? m : m?.msg ?? m?.message))
      .filter(Boolean)
    if (parts.length) return parts.join(', ')
  }
  if (message && typeof message === 'object') {
    const nested = getErrorMessage({ response: { data: message } }, '')
    if (nested) return nested
  }

  if (error.code === 'ECONNABORTED') return 'The request timed out. Please try again.'
  if (!error.response) return 'Network error. Check your connection and try again.'
  if (error.response.status === 403) return 'You do not have permission to do that.'
  if (error.response.status === 404) return 'That record could not be found.'

  return fallback
}
