import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import * as authService from '../api/auth'
import { clearToken, getToken, setToken, setUnauthorizedHandler } from '../api/client'
import { getErrorMessage, unwrap } from '../api/helpers'

const AuthContext = createContext(null)

/** Normalise whatever the API returns into a plain user object. */
function normalizeUser(raw) {
  if (!raw || typeof raw !== 'object') return null
  if (Array.isArray(raw)) return null
  const { token, password, ...user } = raw
  return Object.keys(user).length ? user : null
}

/** Accepts `{ user: {...} }`, `{ data: { user: {...} } }` or a bare user. */
function pickUser(payload) {
  if (!payload || typeof payload !== 'object') return null
  if (payload.user) return normalizeUser(payload.user)
  if (payload.data && typeof payload.data === 'object') return pickUser(payload.data)
  return normalizeUser(payload)
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [initializing, setInitializing] = useState(Boolean(getToken()))
  const navigate = useNavigate()
  const navigateRef = useRef(navigate)
  navigateRef.current = navigate

  const logout = useCallback(() => {
    clearToken()
    setUser(null)
    navigateRef.current('/login', { replace: true })
  }, [])

  // A 401 from any request means the session is dead: drop it and re-auth.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearToken()
      setUser(null)
      const path = window.location.pathname
      if (path !== '/login' && path !== '/register' && path !== '/') {
        navigateRef.current('/login', { replace: true })
      }
    })
    return () => setUnauthorizedHandler(null)
  }, [])

  // Bootstrap the session from a stored token.
  useEffect(() => {
    let cancelled = false

    if (!getToken()) {
      setInitializing(false)
      return undefined
    }

    authService
      .getMe()
      .then((res) => {
        if (cancelled) return
        const found = pickUser(unwrap(res)) ?? pickUser(res?.data)
        if (found) {
          setUser(found)
        } else {
          clearToken()
        }
      })
      .catch(() => {
        if (!cancelled) clearToken()
      })
      .finally(() => {
        if (!cancelled) setInitializing(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  const login = useCallback(async (credentials) => {
    const res = await authService.login(credentials)
    const payload = unwrap(res)
    const token = payload?.token ?? payload?.accessToken ?? res?.data?.token
    const found = pickUser(payload) ?? pickUser(res?.data)

    if (token) setToken(token)
    if (!found) throw new Error('Login succeeded but no user was returned.')
    setUser(found)
    return found
  }, [])

  const register = useCallback(async (values) => {
    const res = await authService.register(values)
    const payload = unwrap(res)
    const token = payload?.token ?? payload?.accessToken
    const found = pickUser(payload) ?? pickUser(res?.data)

    if (token) setToken(token)
    if (found) setUser(found)
    return { token: Boolean(token), user: found }
  }, [])

  const updateUser = useCallback(async (values) => {
    const res = await authService.updateMe(values)
    const payload = unwrap(res)
    const updated = pickUser(payload) ?? pickUser(res?.data)
    if (updated) {
      setUser((prev) => ({ ...prev, ...updated }))
      return updated
    }
    throw new Error(getErrorMessage(res, 'Could not update your profile.'))
  }, [])

  const refreshUser = useCallback(async () => {
    const res = await authService.getMe()
    const found = pickUser(unwrap(res)) ?? pickUser(res?.data)
    if (found) setUser(found)
    return found
  }, [])

  const value = useMemo(
    () => ({
      user,
      initializing,
      isAuthenticated: Boolean(user),
      login,
      register,
      logout,
      updateUser,
      refreshUser,
      setUser,
    }),
    [user, initializing, login, register, logout, updateUser, refreshUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider')
  return ctx
}
