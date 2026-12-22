import { formatPercent } from '../utils/formatters'
import { cx } from '../utils/cx'

/** Horizontal 0..1 probability bar with a label and percentage. */
export default function ProbabilityBar({ label, value, highlight = false, tone = 'blue' }) {
  const pct = Math.max(0, Math.min(1, Number(value) || 0))
  const width = `${(pct * 100).toFixed(2)}%`

  const fill =
    tone === 'emerald'
      ? 'bg-emerald-500'
      : tone === 'amber'
        ? 'bg-amber-500'
        : tone === 'red'
          ? 'bg-red-500'
          : 'bg-blue-500'

  return (
    <div className={cx('rounded-lg px-3 py-2.5', highlight && 'bg-blue-50/70 ring-1 ring-inset ring-blue-100')}>
      <div className="flex items-baseline justify-between gap-3">
        <span className={cx('truncate text-sm', highlight ? 'font-semibold text-slate-900' : 'font-medium text-slate-700')}>
          {label}
        </span>
        <span
          className={cx(
            'shrink-0 text-sm tabular-nums',
            highlight ? 'font-bold text-blue-700' : 'font-medium text-slate-500',
          )}
        >
          {formatPercent(value)}
        </span>
      </div>
      <div
        className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100"
        role="progressbar"
        aria-valuenow={Math.round(pct * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
      >
        <div
          className={cx('h-full rounded-full transition-[width] duration-500', fill)}
          style={{ width }}
        />
      </div>
    </div>
  )
}
