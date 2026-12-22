import { api } from './client'

/** POST /api/auth/register { name, email, password } */
export function register(data) {
  return api.post('/api/auth/register', {
    name: data.name,
    email: data.email,
    password: data.password,
  })
}

/** POST /api/auth/login { email, password } -> { token, user } */
export function login(data) {
  return api.post('/api/auth/login', { email: data.email, password: data.password })
}

/** GET /api/auth/me */
export function getMe() {
  return api.get('/api/auth/me')
}

/** PUT /api/auth/me */
export function updateMe(data) {
  const body = {}
  if (data.name !== undefined) body.name = data.name
  if (data.email !== undefined) body.email = data.email
  if (data.password) body.password = data.password
  return api.put('/api/auth/me', body)
}
