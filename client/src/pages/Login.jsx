import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { useAuth } from '../context/AuthContext'
import { getErrorMessage } from '../api/helpers'
import Spinner from '../components/Spinner'

/** Public sign-in form. */
export default function Login() {
  const { login, isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [serverError, setServerError] = useState(null)

  const from = location.state?.from || '/dashboard'

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    defaultValues: { email: '', password: '' },
    mode: 'onTouched',
  })

  useEffect(() => {
    document.title = 'Sign in · Lung Disease Prediction'
  }, [])

  useEffect(() => {
    if (isAuthenticated) navigate(from, { replace: true })
  }, [isAuthenticated, navigate, from])

  const onSubmit = async (values) => {
    setServerError(null)
    try {
      await login(values)
      navigate(from, { replace: true })
    } catch (error) {
      setServerError(getErrorMessage(error, 'Sign in failed. Check your email and password.'))
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <div className="flex flex-1 items-center justify-center px-4 py-12 sm:px-6">
        <div className="w-full max-w-md">
          <Link to="/" className="mx-auto mb-6 flex w-fit items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 3c-2.4 0-4.1 1.6-4.9 4-.4 1.4-1.4 2.4-2.3 3.6-.9 1.3-1.5 2.5-1.5 4.1 0 3.2 2.4 5.5 5.4 5.5 1.4 0 2.5-.7 3.3-1.8.8 1.1 1.9 1.8 3.3 1.8 3 0 5.4-2.3 5.4-5.5 0-1.6-.6-2.8-1.5-4.1-.9-1.2-1.9-2.2-2.3-3.6C16.1 4.6 14.4 3 12 3Z"
                />
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 8.5v7M9 12h6" />
              </svg>
            </span>
            <span className="text-sm font-bold tracking-tight text-slate-900">Lung Disease Prediction</span>
          </Link>

          <div className="card !p-6 sm:!p-8">
            <h1 className="text-xl font-bold tracking-tight text-slate-900">Welcome back</h1>
            <p className="mt-1.5 text-sm text-slate-500">Sign in to continue to your dashboard.</p>

            {serverError ? (
              <div
                role="alert"
                className="mt-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  className="mt-0.5 h-4 w-4 shrink-0"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"
                  />
                </svg>
                <span>{serverError}</span>
              </div>
            ) : null}

            <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-4">
              <div>
                <label htmlFor="email" className="label">
                  Email address
                </label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  className="input"
                  aria-invalid={Boolean(errors.email)}
                  {...register('email', {
                    required: 'Email is required.',
                    pattern: {
                      value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                      message: 'Enter a valid email address.',
                    },
                  })}
                />
                {errors.email ? <p className="field-error">{errors.email.message}</p> : null}
              </div>

              <div>
                <label htmlFor="password" className="label">
                  Password
                </label>
                <input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="••••••••"
                  className="input"
                  aria-invalid={Boolean(errors.password)}
                  {...register('password', {
                    required: 'Password is required.',
                    minLength: { value: 6, message: 'Password must be at least 6 characters.' },
                  })}
                />
                {errors.password ? <p className="field-error">{errors.password.message}</p> : null}
              </div>

              <button type="submit" disabled={isSubmitting} className="btn btn-primary w-full py-3">
                {isSubmitting ? (
                  <>
                    <Spinner size="sm" />
                    Signing in…
                  </>
                ) : (
                  'Sign in'
                )}
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-slate-500">
              No account yet?{' '}
              <Link to="/register" className="font-semibold text-blue-600 hover:text-blue-700">
                Create one
              </Link>
            </p>
          </div>

          <p className="mt-6 text-center text-xs text-slate-400">
            Screening support only, not a medical diagnosis. Consult a doctor.
          </p>
        </div>
      </div>
    </div>
  )
}
