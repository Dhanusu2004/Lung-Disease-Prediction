const request = require('supertest')
const {
  boot,
  shutdown,
  registerUser,
  createScan,
  setMlMode,
  cleanUploads,
  app,
  PNG_BUFFER,
  JPEG_BUFFER,
  NOT_AN_IMAGE,
} = require('./helpers')

let token
let otherToken

beforeAll(async () => {
  await boot()
  setMlMode('ok')
  token = (await registerUser({ email: 'owner@example.com' })).token
  otherToken = (await registerUser({ email: 'stranger@example.com' })).token
})

afterAll(async () => {
  cleanUploads()
  await shutdown()
})

afterEach(() => {
  setMlMode('ok')
})

describe('POST /api/scans', () => {
  test('creates a scan and returns 201 with the fields the client reads', async () => {
    const res = await createScan(token)

    expect(res.status).toBe(201)
    // NewScan.jsx reads res.data._id
    expect(res.body._id).toBeDefined()
    expect(res.body.patientName).toBe('Grace Liu')
    expect(res.body.age).toBe(52)
    expect(res.body.gender).toBe('Female')
    expect(res.body.symptoms).toBe('Dry cough')
    expect(res.body.smokingHistory).toBe('Former smoker')

    // Model output contract: 0..1 values, heatmap nullable, isMock boolean
    expect(res.body.prediction).toBe('Normal')
    expect(res.body.confidence).toBeGreaterThanOrEqual(0)
    expect(res.body.confidence).toBeLessThanOrEqual(1)
    expect(res.body.probabilities).toEqual({ Normal: 0.87, Pneumonia: 0.13 })
    expect(res.body.heatmap).toBeNull()
    expect(res.body.isMock).toBe(false)
    expect(res.body.createdAt).toBeDefined()

    // Storage internals must never leave the API.
    expect(res.body).not.toHaveProperty('imagePath')
    expect(res.body).not.toHaveProperty('user')
  })

  test('persists a base64 heatmap and isMock from the model', async () => {
    setMlMode('mock')
    const res = await createScan(token, { fields: { patientName: 'Demo Patient' } })

    expect(res.status).toBe(201)
    expect(res.body.isMock).toBe(true)
    expect(typeof res.body.heatmap).toBe('string')
    expect(res.body.heatmap.length).toBeGreaterThan(50)
    // Raw base64, no data: prefix — the client adds that itself.
    expect(res.body.heatmap.startsWith('data:')).toBe(false)
    // Decodes to real PNG bytes.
    const decoded = Buffer.from(res.body.heatmap, 'base64')
    expect(decoded.subarray(0, 4).toString('hex')).toBe('89504e47')
  })

  test('accepts a real JPEG', async () => {
    const res = await createScan(token, {
      image: { buffer: JPEG_BUFFER, filename: 'chest.jpg', contentType: 'image/jpeg' },
    })
    expect(res.status).toBe(201)
  })

  test('rejects a file whose bytes are not actually an image', async () => {
    const res = await createScan(token, {
      image: { buffer: NOT_AN_IMAGE, filename: 'fake.png', contentType: 'image/png' },
    })

    expect(res.status).toBe(400)
    expect(res.body.message).toMatch(/not a real JPG or PNG/i)
  })

  test('rejects a non-image MIME type before it reaches disk logic', async () => {
    const res = await createScan(token, {
      image: { buffer: Buffer.from('GIF89a'), filename: 'anim.gif', contentType: 'image/gif' },
    })

    expect(res.status).toBe(400)
    expect(res.body.message).toMatch(/JPG or PNG/i)
  })

  test('rejects a file larger than 10 MB', async () => {
    // Valid PNG header followed by padding that blows past the 10 MB limit.
    const oversized = Buffer.concat([PNG_BUFFER, Buffer.alloc(10 * 1024 * 1024)])
    const res = await createScan(token, {
      image: { buffer: oversized, filename: 'huge.png', contentType: 'image/png' },
    })

    expect(res.status).toBe(400)
    expect(res.body.message).toMatch(/too large|10 MB/i)
  })

  test('rejects a missing image', async () => {
    const res = await request(app())
      .post('/api/scans')
      .set('Authorization', `Bearer ${token}`)
      .field('patientName', 'No Image')
      .field('age', '30')
      .field('gender', 'Male')
      .field('smokingHistory', 'Never smoked')

    expect(res.status).toBe(400)
    expect(res.body.message).toMatch(/image is required/i)
  })

  test('rejects missing patient details', async () => {
    const res = await request(app())
      .post('/api/scans')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', PNG_BUFFER, { filename: 'x.png', contentType: 'image/png' })
      .field('patientName', 'Half Filled')

    expect(res.status).toBe(400)
    expect(res.body.message).toMatch(/required/i)
  })

  test('rejects an out-of-range age', async () => {
    const res = await createScan(token, { fields: { age: '999' } })
    expect(res.status).toBe(400)
    expect(res.body.message).toMatch(/age/i)
  })

  test('401 without a token', async () => {
    const res = await request(app())
      .post('/api/scans')
      .attach('image', PNG_BUFFER, { filename: 'x.png', contentType: 'image/png' })
    expect(res.status).toBe(401)
  })

  test('maps an unreachable ML service to 503 and stores nothing', async () => {
    const before = await request(app())
      .get('/api/scans')
      .set('Authorization', `Bearer ${token}`)
    const totalBefore = before.body.total

    // Point the client at a port nothing listens on.
    const { env } = require('../src/config/env')
    const original = env.ML_SERVICE_URL
    env.ML_SERVICE_URL = 'http://127.0.0.1:1'

    const res = await createScan(token)

    env.ML_SERVICE_URL = original

    expect(res.status).toBe(503)
    expect(res.body.message).toMatch(/unreachable/i)

    const after = await request(app()).get('/api/scans').set('Authorization', `Bearer ${token}`)
    expect(after.body.total).toBe(totalBefore)
  })

  test('maps an ML service error to a client-readable message', async () => {
    setMlMode('error')
    const res = await createScan(token)
    expect(res.status).toBeGreaterThanOrEqual(400)
    expect(typeof res.body.message).toBe('string')
    expect(res.body.message.length).toBeGreaterThan(0)
  })

  test('rejects a malformed ML service response rather than saving junk', async () => {
    setMlMode('bad-shape')
    const res = await createScan(token)

    expect(res.status).toBe(502)
    expect(res.body.message).toMatch(/unexpected response/i)
  })
})

describe('GET /api/scans', () => {
  test('returns { scans, total, page, limit } — the keys the client extracts', async () => {
    const res = await request(app()).get('/api/scans?page=1&limit=5').set('Authorization', `Bearer ${token}`)

    expect(res.status).toBe(200)
    expect(Array.isArray(res.body.scans)).toBe(true)
    expect(typeof res.body.total).toBe('number')
    expect(res.body.page).toBe(1)
    expect(res.body.limit).toBe(5)
    expect(res.body.scans.length).toBeLessThanOrEqual(5)
  })

  test('never returns another user\'s scans', async () => {
    await createScan(token, { fields: { patientName: 'Owner Secret Patient' } })
    await createScan(otherToken, { fields: { patientName: 'Stranger Secret Patient' } })

    const mine = await request(app()).get('/api/scans?limit=100').set('Authorization', `Bearer ${token}`)
    const theirs = await request(app()).get('/api/scans?limit=100').set('Authorization', `Bearer ${otherToken}`)

    expect(mine.body.scans.some((s) => s.patientName === 'Stranger Secret Patient')).toBe(false)
    expect(theirs.body.scans.some((s) => s.patientName === 'Owner Secret Patient')).toBe(false)
    expect(mine.body.scans.every((s) => s.patientName !== 'Stranger Secret Patient')).toBe(true)
  })

  test('filters by result', async () => {
    const res = await request(app())
      .get('/api/scans?result=Pneumonia&limit=100')
      .set('Authorization', `Bearer ${token}`)

    expect(res.status).toBe(200)
    res.body.scans.forEach((s) => expect(s.prediction).toBe('Pneumonia'))
  })

  test('searches by patient name', async () => {
    await createScan(token, { fields: { patientName: 'Zorblatt Unique' } })

    const hit = await request(app()).get('/api/scans?search=zorblatt').set('Authorization', `Bearer ${token}`)
    expect(hit.status).toBe(200)
    expect(hit.body.total).toBeGreaterThanOrEqual(1)
    expect(hit.body.scans[0].patientName).toBe('Zorblatt Unique')

    const miss = await request(app()).get('/api/scans?search=qqqqnonexistent').set('Authorization', `Bearer ${token}`)
    expect(miss.body.total).toBe(0)
    expect(miss.body.scans).toEqual([])
  })

  test('search treats regex metacharacters literally', async () => {
    const all = await request(app()).get('/api/scans?limit=100').set('Authorization', `Bearer ${token}`)
    expect(all.body.total).toBeGreaterThan(0)

    // `.*` unescaped would match every patient name; escaped it matches only a
    // literal ".*" name, which nobody has, so the result must be empty.
    const res = await request(app()).get('/api/scans?search=.*&limit=100').set('Authorization', `Bearer ${token}`)
    expect(res.status).toBe(200)
    expect(res.body.scans).toEqual([])
  })

  test('filters by date range', async () => {
    const today = new Date().toISOString().slice(0, 10)
    const future = '2999-01-01'

    const inRange = await request(app())
      .get(`/api/scans?from=${today}&to=${today}&limit=100`)
      .set('Authorization', `Bearer ${token}`)
    expect(inRange.status).toBe(200)

    const outOfRange = await request(app())
      .get(`/api/scans?from=${future}&to=${future}&limit=100`)
      .set('Authorization', `Bearer ${token}`)
    expect(outOfRange.status).toBe(200)
    expect(outOfRange.body.total).toBe(0)
  })

  test('rejects a malformed date with 400', async () => {
    const res = await request(app()).get('/api/scans?from=yesterday').set('Authorization', `Bearer ${token}`)
    expect(res.status).toBe(400)
    expect(typeof res.body.message).toBe('string')
  })

  test('rejects an out-of-range limit', async () => {
    const res = await request(app()).get('/api/scans?limit=9999').set('Authorization', `Bearer ${token}`)
    expect(res.status).toBe(400)
  })

  test('401 without a token', async () => {
    const res = await request(app()).get('/api/scans')
    expect(res.status).toBe(401)
  })
})

describe('GET /api/scans/:id', () => {
  test('returns the scan to its owner', async () => {
    const created = await createScan(token, { fields: { patientName: 'Owned By Owner' } })
    const res = await request(app())
      .get(`/api/scans/${created.body._id}`)
      .set('Authorization', `Bearer ${token}`)

    expect(res.status).toBe(200)
    expect(res.body._id).toBe(created.body._id)
    expect(res.body.patientName).toBe('Owned By Owner')
    expect(res.body).not.toHaveProperty('data')
  })

  test('404 for another user\'s scan (no ID probing)', async () => {
    const created = await createScan(token)
    const res = await request(app())
      .get(`/api/scans/${created.body._id}`)
      .set('Authorization', `Bearer ${otherToken}`)

    expect(res.status).toBe(404)
  })

  test('404 for an unknown id', async () => {
    const res = await request(app())
      .get('/api/scans/aaaaaaaaaaaaaaaaaaaaaaaa')
      .set('Authorization', `Bearer ${token}`)
    expect(res.status).toBe(404)
  })

  test('404 for a malformed id (indistinguishable from a missing scan)', async () => {
    const res = await request(app()).get('/api/scans/not-an-objectid').set('Authorization', `Bearer ${token}`)
    expect(res.status).toBe(404)
    expect(typeof res.body.message).toBe('string')
  })
})

describe('GET /api/scans/:id/image', () => {
  test('serves the image bytes with the right content type', async () => {
    const created = await createScan(token)
    const res = await request(app())
      .get(`/api/scans/${created.body._id}/image`)
      .set('Authorization', `Bearer ${token}`)

    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toMatch(/image\/png/)
    expect(res.body.length).toBeGreaterThan(0)
    // PNG magic bytes come back intact.
    expect(res.body[0]).toBe(0x89)
    expect(res.body[1]).toBe(0x50)
  })

  test('serves JPEG with image/jpeg', async () => {
    const created = await createScan(token, {
      image: { buffer: JPEG_BUFFER, filename: 'c.jpg', contentType: 'image/jpeg' },
    })
    const res = await request(app())
      .get(`/api/scans/${created.body._id}/image`)
      .set('Authorization', `Bearer ${token}`)

    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toMatch(/image\/jpeg/)
  })

  test('404 for another user\'s image', async () => {
    const created = await createScan(token)
    const res = await request(app())
      .get(`/api/scans/${created.body._id}/image`)
      .set('Authorization', `Bearer ${otherToken}`)

    expect(res.status).toBe(404)
  })

  test('401 without a token', async () => {
    const created = await createScan(token)
    const res = await request(app()).get(`/api/scans/${created.body._id}/image`)
    expect(res.status).toBe(401)
  })
})

describe('GET /api/scans/:id/report', () => {
  test('returns a PDF with a sensible filename', async () => {
    const created = await createScan(token, { fields: { patientName: 'Report Person' } })
    const res = await request(app())
      .get(`/api/scans/${created.body._id}/report`)
      .set('Authorization', `Bearer ${token}`)

    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toMatch(/application\/pdf/)
    expect(res.headers['content-disposition']).toMatch(/attachment; filename="Report-Person-.*-report\.pdf"/)
    // PDF magic bytes
    expect(res.body.subarray(0, 4).toString('latin1')).toBe('%PDF')
  })

  test('embeds the disclaimer the client promises', async () => {
    const created = await createScan(token)
    const res = await request(app())
      .get(`/api/scans/${created.body._id}/report`)
      .set('Authorization', `Bearer ${token}`)

    // Text lives in FlateDecode-compressed content streams; inflate them all
    // and search the decoded bytes.
    const zlib = require('zlib')
    const raw = res.body.toString('latin1')
    const streams = [...raw.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)]

    const decoded = streams
      .map((m) => {
        try {
          return zlib.inflateSync(Buffer.from(m[1], 'latin1')).toString('latin1')
        } catch {
          return ''
        }
      })
      .join('\n')

    // PDFKit splits text into hex fragments inside TJ arrays with kerning
    // numbers between them — decode each fragment and rejoin in order.
    const text = [...decoded.matchAll(/<([0-9A-Fa-f\s]+)>/g)]
      .map((m) => Buffer.from(m[1].replace(/\s+/g, ''), 'hex').toString('latin1'))
      .join('')

    expect(text).toContain('Screening support only, not a medical diagnosis. Consult a doctor.')
  })

  test('404 for another user\'s report', async () => {
    const created = await createScan(token)
    const res = await request(app())
      .get(`/api/scans/${created.body._id}/report`)
      .set('Authorization', `Bearer ${otherToken}`)

    expect(res.status).toBe(404)
  })
})

describe('DELETE /api/scans/:id', () => {
  test('deletes an owned scan', async () => {
    const created = await createScan(token, { fields: { patientName: 'Delete Me' } })
    const id = created.body._id

    const del = await request(app()).delete(`/api/scans/${id}`).set('Authorization', `Bearer ${token}`)
    expect(del.status).toBe(200)

    const after = await request(app()).get(`/api/scans/${id}`).set('Authorization', `Bearer ${token}`)
    expect(after.status).toBe(404)
  })

  test('404 when deleting another user\'s scan', async () => {
    const created = await createScan(token, { fields: { patientName: "Stranger's scan" } })

    const del = await request(app())
      .delete(`/api/scans/${created.body._id}`)
      .set('Authorization', `Bearer ${otherToken}`)

    expect(del.status).toBe(404)

    // Still there for the owner.
    const still = await request(app())
      .get(`/api/scans/${created.body._id}`)
      .set('Authorization', `Bearer ${token}`)
    expect(still.status).toBe(200)
  })

  test('401 without a token', async () => {
    const created = await createScan(token)
    const res = await request(app()).delete(`/api/scans/${created.body._id}`)
    expect(res.status).toBe(401)
  })
})
