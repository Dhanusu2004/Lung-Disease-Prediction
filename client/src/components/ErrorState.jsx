import { cx } from '../utils/cx'

/** Error state with an optional retry action. */
export default function ErrorState({ title = 'Something went wrong', message, onRetry, className }) {
  return (
    <div
      role="alert"
      className={cx(
        'flex flex-col items-center justify-center gap-3 rounded-xl border border-red-200 bg-red-50 px-6 py-12 text-center',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="flex h-11 w-11 items-center justify-center rounded-full bg-red-100 text-red-600"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"
          />
        </svg>
      </span>
      <h3 className="text-base font-semibold text-red-800">{title}</h3>
      {message ? <p className="max-w-md text-sm text-red-700">{message}</p> : null}
      {onRetry ? (
        <button type="button" onClick={onRetry} className="btn btn-secondary mt-1">
          Try again
        </button>
      ) : null}
    </div>
  )
}
