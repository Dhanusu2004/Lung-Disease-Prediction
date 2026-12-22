import { PAGE_SIZE_OPTIONS } from '../utils/constants'
import { cx } from '../utils/cx'

function PageButton({ children, disabled, active, onClick, label }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        'min-w-9 rounded-lg border px-3 py-1.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-40',
        active
          ? 'border-blue-600 bg-blue-600 text-white'
          : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50',
      )}
    >
      {children}
    </button>
  )
}

function buildPages(page, totalPages) {
  const pages = []
  const window = 2
  const start = Math.max(1, page - window)
  const end = Math.min(totalPages, page + window)

  if (start > 1) {
    pages.push(1)
    if (start > 2) pages.push('…')
  }
  for (let i = start; i <= end; i += 1) pages.push(i)
  if (end < totalPages) {
    if (end < totalPages - 1) pages.push('…')
    pages.push(totalPages)
  }
  return pages
}

/** Pagination + page-size control for list pages. */
export default function Pagination({
  page,
  totalPages,
  total,
  limit,
  onPageChange,
  onLimitChange,
  noun = 'results',
}) {
  const pages = buildPages(page, totalPages)
  const from = total === 0 ? 0 : (page - 1) * limit + 1
  const to = Math.min(page * limit, total)

  return (
    <div className="flex flex-col gap-4 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-slate-500">
        {total === 0 ? (
          <>No {noun} found.</>
        ) : (
          <>
            Showing <span className="font-semibold text-slate-700">{from}</span>–
            <span className="font-semibold text-slate-700">{to}</span> of{' '}
            <span className="font-semibold text-slate-700">{total}</span> {noun}
          </>
        )}
      </p>

      <div className="flex flex-wrap items-center gap-3">
        {onLimitChange ? (
          <label className="flex items-center gap-2 text-sm text-slate-500">
            Per page
            <select
              value={limit}
              onChange={(event) => onLimitChange(Number(event.target.value))}
              className="input !w-auto !py-1.5 text-sm"
            >
              {PAGE_SIZE_OPTIONS.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <nav aria-label="Pagination" className="flex items-center gap-1.5">
          <PageButton label="Previous page" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
            ‹
          </PageButton>
          {pages.map((entry, index) =>
            entry === '…' ? (
              <span key={`gap-${index}`} className="px-1 text-sm text-slate-400">
                …
              </span>
            ) : (
              <PageButton
                key={entry}
                label={`Page ${entry}`}
                active={entry === page}
                onClick={() => onPageChange(entry)}
              >
                {entry}
              </PageButton>
            ),
          )}
          <PageButton label="Next page" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
            ›
          </PageButton>
        </nav>
      </div>
    </div>
  )
}
