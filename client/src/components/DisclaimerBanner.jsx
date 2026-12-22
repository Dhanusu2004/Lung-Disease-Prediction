import { DISCLAIMER } from '../utils/constants'
import { cx } from '../utils/cx'

/**
 * The mandatory screening disclaimer. Shown on New Scan, Result and next to
 * the report button (via `compact`).
 */
export default function DisclaimerBanner({ compact = false, className }) {
  if (compact) {
    return (
      <p className={cx('flex items-start gap-1.5 text-xs text-slate-500', className)}>
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          className="mt-0.5 h-3.5 w-3.5 shrink-0"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"
          />
        </svg>
        <span>{DISCLAIMER}</span>
      </p>
    )
  }

  return (
    <div
      role="note"
      className={cx(
        'flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3.5',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-700"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 16v-5m0-3h.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z" />
        </svg>
      </span>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-blue-900">Important</p>
        <p className="mt-0.5 text-sm leading-relaxed text-blue-800">{DISCLAIMER}</p>
      </div>
    </div>
  )
}
