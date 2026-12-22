import Spinner from './Spinner'
import { cx } from '../utils/cx'

/** Full-card loading state for data pages. */
export default function LoadingState({ label = 'Loading…', className }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cx('flex flex-col items-center justify-center gap-4 rounded-xl border border-slate-200 bg-white px-6 py-16', className)}
    >
      <Spinner size="lg" />
      <p className="text-sm font-medium text-slate-500">{label}</p>
    </div>
  )
}
