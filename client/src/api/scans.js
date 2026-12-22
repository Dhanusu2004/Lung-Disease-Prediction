import { api } from './client'

/**
 * POST /api/scans — multipart/form-data.
 * `image` is the File; the rest are patient detail fields.
 */
export function createScan(formData, onUploadProgress) {
  return api.post('/api/scans', formData, {
    timeout: 180000, // model inference can take a while
    onUploadProgress,
  })
}

/** GET /api/scans?page&limit&search&result&from&to */
export function listScans(params = {}) {
  const query = {}
  if (params.page) query.page = params.page
  if (params.limit) query.limit = params.limit
  if (params.search) query.search = params.search
  if (params.result) query.result = params.result
  if (params.from) query.from = params.from
  if (params.to) query.to = params.to
  return api.get('/api/scans', { params: query })
}

/** GET /api/scans/:id */
export function getScan(id) {
  return api.get(`/api/scans/${encodeURIComponent(id)}`)
}

/** DELETE /api/scans/:id */
export function deleteScan(id) {
  return api.delete(`/api/scans/${encodeURIComponent(id)}`)
}

/**
 * GET /api/scans/:id/image — requires the auth token, so the image is pulled
 * as a blob and turned into an object URL (revoke it when unmounted).
 */
export async function fetchScanImage(id) {
  const res = await api.get(`/api/scans/${encodeURIComponent(id)}/image`, {
    responseType: 'blob',
    timeout: 60000,
  })
  return URL.createObjectURL(res.data)
}

/**
 * GET /api/scans/:id/report — downloads the PDF report with the auth token.
 */
export async function downloadScanReport(id, filename = 'scan-report.pdf') {
  const res = await api.get(`/api/scans/${encodeURIComponent(id)}/report`, {
    responseType: 'blob',
    timeout: 60000,
  })

  const blob = res.data instanceof Blob ? res.data : new Blob([res.data])
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

/** GET /api/stats */
export function getStats() {
  return api.get('/api/stats')
}
