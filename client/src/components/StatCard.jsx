import { cx } from '../utils/cx'

const TONES = {
  blue: 'bg-blue-50 text-blue-600',
  emerald: 'bg-emerald-50 text-emerald-600',
  amber: 'bg-amber-50 text-amber-600',
  red: 'bg-red-50 text-red-600',
  slate: 'bg-slate-100 text-slate-600',
}

/** Dashboard KPI tile. */
export default function StatCard({ label, value, hint, tone = 'blue', icon, className }) {
  return (
    <div className={cx('card flex items-start gap-4', className)}>
      {icon ? (
        <span
          aria-hidden="true"
          className={cx('flex h-11 w-11 shrink-0 items-center justify-center rounded-lg', TONES[tone] ?? TONES.blue)}
        >
          {icon}
        </span>
      ) : null}
      <div className="min-w-0">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">{value}</p>
        {hint ? <p className="mt-1 truncate text-xs text-slate-400">{hint}</p> : null}
      </div>
    </div>
  )
}
