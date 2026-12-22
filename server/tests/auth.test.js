const request = require('supertest')
const { boot, shutdown, registerUser, loginUser, app } = require('./helpers')

beforeAll(async () => {
  await boot()
})

afterAll(async () => {
  await shutdown()
})

describe('POST /api/auth/register', () => {
  test('creates a user and returns { token, user } without a password', async () => {
    const res = await request(app())
      .post('/api/auth/register')
      .send({ name: 'Grace Hopper', email: 'grace@example.com', password: 'secret123' })

    expect(res.status).toBe(201)
    expect(typeof res.body.token).toBe('string')
    expect(res.body.token.length).toBeGreaterThan(20)
    expect(res.body.user).toMatchObject({ name: 'Grace Hopper', email: 'grace@example.com' })
    expect(res.body.user._id).toBeDefined()
    expect(res.body.user).not.toHaveProperty('password')
    // The client's unwrap() must NOT see a `data` key on user objects.
    expect(res.body.user).not.toHaveProperty('data')
  })

  test('rejects a duplicate email with 409 and a readable message', async () => {
    await registerUser({ email: 'dupe@example.com' })
    const res = await request(app())
      .post('/api/auth/register')
      .send({ name: 'Other Person', email: 'DUPE@example.com', password: 'secret123' })

    expect(res.status).toBe(409)
    expect(res.body.message).toBe('That email is already registered.')
  })

  test('rejects an invalid email with 400', async () => {
    const res = await request(app())
      .post('/api/auth/register')
      .send({ name: 'No Mail', email: 'not-an-email', password: 'secret123' })

    expect(res.status).toBe(400)
    expect(typeof res.body.message).toBe('string')
    expect(res.body.message).toMatch(/valid email/i)
  })

  test('rejects a short password with 400', async () => {
    const res = await request(app())
      .post('/api/auth/register')
      .send({ name: 'Short Pw', email: 'short@example.com', password: '123' })

    expect(res.status).toBe(400)
    expect(res.body.message).toMatch(/at least 6 characters/i)
  })

  test('rejects a missing body with 400', async () => {
    const res = await request(app()).post('/api/auth/register').send({})
    expect(res.status).toBe(400)
    expect(typeof res.body.message).toBe('string')
  })
})

describe('POST /api/auth/login', () => {
  test('returns { token, user } for valid credentials', async () => {
    const { email, password } = await registerUser({ email: 'login-ok@example.com' })
    const res = await loginUser(email, password)

    expect(res.status).toBe(200)
    expect(typeof res.body.token).toBe('string')
    expect(res.body.user.email).toBe(email)
    expect(res.body.user).not.toHaveProperty('password')
  })

  test('returns 401 with a message for a wrong password', async () => {
    const { email } = await registerUser({ email: 'login-bad@example.com' })
    const res = await loginUser(email, 'wrong-password')

    expect(res.status).toBe(401)
    expect(res.body.message).toBe('Invalid email or password.')
  })

  test('returns 401 for an unknown account (no enumeration)', async () => {
    const res = await loginUser('nobody@example.com', 'secret123')
    expect(res.status).toBe(401)
    expect(res.body.message).toBe('Invalid email or password.')
  })
})

describe('GET /api/auth/me', () => {
  test('returns the current user for a valid token', async () => {
    const { token, user } = await registerUser({ email: 'me@example.com' })
    const res = await request(app()).get('/api/auth/me').set('Authorization', `Bearer ${token}`)

    expect(res.status).toBe(200)
    expect(res.body._id).toBe(user._id)
    expect(res.body).not.toHaveProperty('password')
    // Bare object — no `data` wrapper the client would mis-unwrap.
    expect(res.body).not.toHaveProperty('data')
  })

  test('401 without a token', async () => {
    const res = await request(app()).get('/api/auth/me')
    expect(res.status).toBe(401)
    expect(typeof res.body.message).toBe('string')
  })

  test('401 with a malformed token', async () => {
    const res = await request(app()).get('/api/auth/me').set('Authorization', 'Bearer not-a-jwt')
    expect(res.status).toBe(401)
  })

  test('401 with a token signed by someone else', async () => {
    const jwt = require('jsonwebtoken')
    const forged = jwt.sign({ sub: '000000000000000000000000' }, 'a-completely-different-secret-value')
    const res = await request(app()).get('/api/auth/me').set('Authorization', `Bearer ${forged}`)
    expect(res.status).toBe(401)
  })

  test('401 with the wrong auth scheme', async () => {
    const { token } = await registerUser({ email: 'scheme@example.com' })
    const res = await request(app()).get('/api/auth/me').set('Authorization', `Basic ${token}`)
    expect(res.status).toBe(401)
  })
})

describe('PUT /api/auth/me', () => {
  test('updates the name', async () => {
    const { token } = await registerUser({ email: 'upd@example.com' })
    const res = await request(app())
      .put('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Renamed User' })

    expect(res.status).toBe(200)
    expect(res.body.name).toBe('Renamed User')

    const me = await request(app()).get('/api/auth/me').set('Authorization', `Bearer ${token}`)
    expect(me.body.name).toBe('Renamed User')
  })

  test('updates the password so the new one logs in', async () => {
    const { token, email } = await registerUser({ email: 'pw@example.com', password: 'original1' })
    const res = await request(app())
      .put('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ password: 'brandnew1' })

    expect(res.status).toBe(200)
    expect(res.body).not.toHaveProperty('password')

    expect((await loginUser(email, 'brandnew1')).status).toBe(200)
    expect((await loginUser(email, 'original1')).status).toBe(401)
  })

  test('rejects an email already taken by another user', async () => {
    await registerUser({ email: 'taken@example.com' })
    const { token } = await registerUser({ email: 'other@example.com' })

    const res = await request(app())
      .put('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ email: 'taken@example.com' })

    expect(res.status).toBe(409)
  })

  test('allows keeping the same email', async () => {
    const { token, email } = await registerUser({ email: 'keep@example.com' })
    const res = await request(app())
      .put('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ email })

    expect(res.status).toBe(200)
    expect(res.body.email).toBe(email)
  })

  test('rejects an empty body', async () => {
    const { token } = await registerUser({ email: 'empty@example.com' })
    const res = await request(app()).put('/api/auth/me').set('Authorization', `Bearer ${token}`).send({})
    expect(res.status).toBe(400)
  })
})

describe('GET /api/health', () => {
  test('responds without authentication', async () => {
    const res = await request(app()).get('/api/health')
    expect(res.status).toBe(200)
    expect(res.body.status).toBe('ok')
  })
})
