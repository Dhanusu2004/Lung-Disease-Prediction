import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useAuth } from '../context/AuthContext'
import { getErrorMessage } from '../api/helpers'
import { formatDate } from '../utils/formatters'
import LoadingState from '../components/LoadingState'
import ErrorState from '../components/ErrorState'
import Spinner from '../components/Spinner'

/** Profile: view and update account details. */
export default function Profile() {
  const { user, initializing, updateUser } = useAuth()
  const [serverError, setServerError] = useState(null)
  const [saved, setSaved] = useState(false)

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({
    defaultValues: { name: '', email: '', password: '' },
    mode: 'onTouched',
  })

  const password = watch('password')

  useEffect(() => {
    if (user) {
      reset({ name: user.name ?? '', email: user.email ?? '', password: '' })
    }
  }, [user, reset])

  useEffect(() => {
    if (saved) {
      const timer = setTimeout(() => setSaved(false), 3500)
      return () => clearTimeout(timer)
    }
    return undefined
  }, [saved])

  if (initializing) {
    return <LoadingState label="Loading your profile…" />
  }

  if (!user) {
    return <ErrorState title="No profile found" message="Sign in again to view your profile." />
  }

  const onSubmit = async (values) => {
    setServerError(null)
    setSaved(false)
    try {
      const payload = {}
      if (values.name.trim() !== (user.name ?? '')) payload.name = values.name.trim()
      if (values.email.trim() !== (user.email ?? '')) payload.email = values.email.trim()
      if (values.password) payload.password = values.password

      if (Object.keys(payload).length === 0) {
        setSaved(true)
        return
      }

      await updateUser(payload)
      reset({ name: values.name, email: values.email, password: '' })
      setSaved(true)
    } catch (error) {
      setServerError(getErrorMessage(error, 'Could not update your profile.'))
    }
  }

  const initials = String(user.name || 'U')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')

  return (
    <div className="mx-auto max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Profile</h1>
        <p className="mt-1 text-sm text-slate-500">Manage your account details.</p>
      </div>

      {/* Summary */}
      <div className="card mt-6 flex items-center gap-4">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-blue-100 text-lg font-bold text-blue-700">
          {initials || 'U'}
        </span>
        <div className="min-w-0">
          <p className="truncate text-base font-semibold text-slate-900">{user.name}</p>
          <p className="truncate text-sm text-slate-500">{user.email}</p>
          {user.createdAt ? (
            <p className="mt-1 text-xs text-slate-400">Member since {formatDate(user.createdAt, { withTime: false })}</p>
          ) : null}
        </div>
      </div>

      {/* Edit form */}
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="card mt-6">
        <h2 className="text-sm font-semibold text-slate-900">Account details</h2>

        {serverError ? (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700"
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

        {saved ? (
          <div
            role="status"
            className="mt-4 flex items-center gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm font-medium text-emerald-700"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4">
              <path strokeLinecap="round" strokeLinejoin="round" d="m5 13 4 4L19 7" />
            </svg>
            Your profile has been updated.
          </div>
        ) : null}

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="profile-name" className="label">
              Full name
            </label>
            <input
              id="profile-name"
              type="text"
              autoComplete="name"
              className="input"
              aria-invalid={Boolean(errors.name)}
              {...register('name', {
                required: 'Name is required.',
                minLength: { value: 2, message: 'Name must be at least 2 characters.' },
                maxLength: { value: 80, message: 'Name is too long.' },
              })}
            />
            {errors.name ? <p className="field-error">{errors.name.message}</p> : null}
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="profile-email" className="label">
              Email address
            </label>
            <input
              id="profile-email"
              type="email"
              autoComplete="email"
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

          <div className="sm:col-span-2 border-t border-slate-100 pt-4">
            <label htmlFor="profile-password" className="label">
              New password <span className="font-normal text-slate-400">(leave blank to keep current)</span>
            </label>
            <input
              id="profile-password"
              type="password"
              autoComplete="new-password"
              placeholder="At least 6 characters"
              className="input"
              aria-invalid={Boolean(errors.password)}
              {...register('password', {
                minLength: { value: 6, message: 'Password must be at least 6 characters.' },
                maxLength: { value: 128, message: 'Password is too long.' },
              })}
            />
            {errors.password ? <p className="field-error">{errors.password.message}</p> : null}
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              reset({ name: user.name ?? '', email: user.email ?? '', password: '' })
              setServerError(null)
            }}
            disabled={isSubmitting}
          >
            Reset
          </button>
          <button
            type="submit"
            className="btn btn-primary min-w-[9rem]"
            disabled={isSubmitting || (!isDirty && !password)}
          >
            {isSubmitting ? (
              <>
                <Spinner size="sm" />
                Saving…
              </>
            ) : (
              'Save changes'
            )}
          </button>
        </div>
      </form>

      {/* Session info */}
      <div className="card mt-6">
        <h2 className="text-sm font-semibold text-slate-900">Session</h2>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-slate-400">Account ID</dt>
            <dd className="mt-0.5 break-all font-medium text-slate-700">{user._id ?? user.id ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-slate-400">Role</dt>
            <dd className="mt-0.5 font-medium text-slate-700">{user.role ?? 'user'}</dd>
          </div>
        </dl>
      </div>

      <p className="mt-6 text-center text-xs text-slate-400">
        Screening support only, not a medical diagnosis. Consult a doctor.
      </p>
    </div>
  )
}
