const request = require('supertest')
const { boot, shutdown, registerUser, createScan, setMlMode, app } = require('./helpers')

let token
let otherToken

beforeAll(async () => {
  await boot()
  setMlMode('ok')
  token = (await registerUser({ email: 'stats-owner@example.com' })).token
  otherToken = (await registerUser({ email: 'stats-stranger@example.com' })).token
})

afterAll(async () => {
  await shutdown()
})

describe('GET /api/stats', () => {
  test('returns { totalScans, byClass, recent } as Dashboard.jsx expects', async () => {
    const res = await request(app()).get('/api/stats').set('Authorization', `Bearer ${token}`)

    expect(res.status).toBe(200)
    expect(typeof res.body.totalScans).toBe('number')
    expect(res.body.byClass).toBeInstanceOf(Object)
    expect(Array.isArray(res.body.recent)).toBe(true)
    expect(res.body.recent.length).toBeLessThanOrEqual(5)

    // No `data` wrapper — unwrap() would otherwise mis-read it.
    expect(res.body).not.toHaveProperty('data')
  })

  test('counts scans by prediction class', async () => {
    // Stub returns "Normal" by default and "Pneumonia" in mock mode.
    await createScan(token)
    await createScan(token)
    setMlMode('mock')
    await createScan(token)
    setMlMode('ok')

    const res = await request(app()).get('/api/stats').set('Authorization', `Bearer ${token}`)

    expect(res.status).toBe(200)
    expect(res.body.totalScans).toBeGreaterThanOrEqual(3)
    expect(res.body.byClass.Normal).toBeGreaterThanOrEqual(2)
    expect(res.body.byClass.Pneumonia).toBeGreaterThanOrEqual(1)

    // Counts must add up.
    const sum = Object.values(res.body.byClass).reduce((a, b) => a + b, 0)
    expect(sum).toBe(res.body.totalScans)
  })

  test('returns the 5 most recent scans, newest first', async () => {
    const res = await request(app()).get('/api/stats').set('Authorization', `Bearer ${token}`)
    expect(res.body.recent.length).toBeGreaterThan(0)

    const dates = res.body.recent.map((s) => new Date(s.createdAt).getTime())
    const sorted = [...dates].sort((a, b) => b - a)
    expect(dates).toEqual(sorted)

    // Recent items carry the fields the dashboard card renders.
    res.body.recent.forEach((s) => {
      expect(s).toHaveProperty('_id')
      expect(s).toHaveProperty('patientName')
      expect(s).toHaveProperty('prediction')
      expect(s).toHaveProperty('confidence')
      expect(s).toHaveProperty('isMock')
    })
  })

  test('scopes stats to the requesting user', async () => {
    await createScan(otherToken, { fields: { patientName: 'Stranger Only' } })

    const mine = await request(app()).get('/api/stats').set('Authorization', `Bearer ${token}`)
    const theirs = await request(app()).get('/api/stats').set('Authorization', `Bearer ${otherToken}`)

    expect(mine.body.recent.some((s) => s.patientName === 'Stranger Only')).toBe(false)
    expect(theirs.body.recent.some((s) => s.patientName === 'Stranger Only')).toBe(true)
    expect(theirs.body.totalScans).toBeGreaterThanOrEqual(1)
  })

  test('returns zeros for a user with no scans', async () => {
    const fresh = await registerUser({ email: 'stats-empty@example.com' })
    const res = await request(app()).get('/api/stats').set('Authorization', `Bearer ${fresh.token}`)

    expect(res.status).toBe(200)
    expect(res.body.totalScans).toBe(0)
    expect(res.body.byClass).toEqual({})
    expect(res.body.recent).toEqual([])
  })

  test('401 without a token', async () => {
    const res = await request(app()).get('/api/stats')
    expect(res.status).toBe(401)
  })
})
