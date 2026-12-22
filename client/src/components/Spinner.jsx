import { cx } from '../utils/cx'

/**
 * Inline spinner. Renders a <span> so it can safely sit inside <button>,
 * <p> and other phrasing-content parents.
 */
export default function Spinner({ label, size = 'md', className }) {
  const dimension =
    size === 'sm' ? 'h-4 w-4 border-2' : size === 'lg' ? 'h-10 w-10 border-[3px]' : 'h-6 w-6 border-2'

  return (
    <span role="status" aria-live="polite" className={cx('inline-flex items-center justify-center gap-3', className)}>
      <span
        aria-hidden="true"
        className={cx(dimension, 'animate-spin rounded-full border-blue-200 border-t-blue-600')}
      />
      <span className="sr-only">Loading</span>
      {label ? <span className="text-sm font-medium text-slate-500">{label}</span> : null}
    </span>
  )
}
