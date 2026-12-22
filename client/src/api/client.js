import axios from 'axios'

export const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000'

export const TOKEN_KEY = 'token'

export function getToken() {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token)
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY)
}

/** Single axios instance used by every service in this folder. */
export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
  headers: { Accept: 'application/json' },
})

/** Attach the JWT to every outgoing request. */
api.interceptors.request.use((config) => {
  const token = getToken()
  if (token) {
    config.headers = config.headers ?? {}
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

/** Endpoints where a 401 means "bad credentials", not "session expired". */
const AUTH_PATHS = ['/api/auth/login', '/api/auth/register']

let onUnauthorized = () => {}

/** Registered by AuthContext so a 401 anywhere clears the session. */
export function setUnauthorizedHandler(handler) {
  onUnauthorized = typeof handler === 'function' ? handler : () => {}
}

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status
    const url = String(error?.config?.url ?? '')
    const isAuthAttempt = AUTH_PATHS.some((path) => url.includes(path))

    if (status === 401 && !isAuthAttempt) {
      clearToken()
      onUnauthorized()
    }

    return Promise.reject(error)
  },
)

export default api
