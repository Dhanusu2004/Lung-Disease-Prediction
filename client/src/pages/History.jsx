import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { deleteScan, listScans } from '../api/scans'
import { extractList, extractTotal, getErrorMessage, unwrap } from '../api/helpers'
import { formatDate, formatPercent, plural } from '../utils/formatters'
import { classLabel, stylesFor } from '../utils/prediction'
import { KNOWN_CLASSES } from '../utils/constants'
import { cx } from '../utils/cx'
import LoadingState from '../components/LoadingState'
import ErrorState from '../components/ErrorState'
import EmptyState from '../components/EmptyState'
import Pagination from '../components/Pagination'
import ConfirmModal from '../components/ConfirmModal'
import Badge from '../components/Badge'
import DisclaimerBanner from '../components/DisclaimerBanner'

const DEBOUNCE_MS = 400

function useDebounced(value, delay) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}

/** Scan archive: search, filters, pagination and confirmed deletion. */
export default function History() {
  const [items, setItems] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)

  const [search, setSearch] = useState('')
  const [result, setResult] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')

  const debouncedSearch = useDebounced(search, DEBOUNCE_MS)

  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [actionError, setActionError] = useState(null)

  // Any filter change resets to the first page.
  useEffect(() => {
    setPage(1)
  }, [debouncedSearch, result, from, to, limit])

  const fetchScans = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = { page, limit }
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim()
      if (result) params.result = result
      if (from) params.from = from
      if (to) params.to = to

      const res = await listScans(params)
      const payload = unwrap(res)
      const list = extractList(payload)

      setItems(list)
      setTotal(extractTotal(payload, list.length))
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load your scan history.'))
      setItems([])
      setTotal(0)
    } finally {
      setLoading(false)
    }
  }, [page, limit, debouncedSearch, result, from, to])

  useEffect(() => {
    fetchScans()
  }, [fetchScans])

  const totalPages = Math.max(1, Math.ceil(total / limit))

  // Filter options: known classes plus anything seen in the data.
  const resultOptions = useMemo(() => {
    const seen = items.map((item) => item?.prediction).filter(Boolean)
    return Array.from(new Set([...KNOWN_CLASSES, ...seen]))
  }, [items])

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    setActionError(null)
    try {
      await deleteScan(deleteTarget._id ?? deleteTarget.id)
      setDeleteTarget(null)
      await fetchScans()
    } catch (err) {
      setActionError(getErrorMessage(err, 'The scan could not be deleted.'))
      setDeleteTarget(null)
    } finally {
      setDeleting(false)
    }
  }

  const hasFilters = Boolean(debouncedSearch.trim() || result || from || to)

  const clearFilters = () => {
    setSearch('')
    setResult('')
    setFrom('')
    setTo('')
  }

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Scan history</h1>
          <p className="mt-1 text-sm text-slate-500">
            Search, filter and manage every screening you have run.
          </p>
        </div>
        <Link to="/scans/new" className="btn btn-primary">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14M5 12h14" />
          </svg>
          New scan
        </Link>
      </div>

      {/* Filters */}
      <div className="card mt-6 !p-4">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-1">
            <label htmlFor="history-search" className="sr-only">
              Search by patient name
            </label>
            <div className="relative">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.3-4.3M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z" />
              </svg>
              <input
                id="history-search"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search patient name…"
                className="input !pl-9"
              />
            </div>
          </div>

          <div>
            <label htmlFor="history-result" className="sr-only">
              Filter by result
            </label>
            <select
              id="history-result"
              value={result}
              onChange={(event) => setResult(event.target.value)}
              className="input"
            >
              <option value="">All results</option>
              {resultOptions.map((option) => (
                <option key={option} value={option}>
                  {classLabel(option)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="history-from" className="sr-only">
              From date
            </label>
            <input
              id="history-from"
              type="date"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
              className="input"
              aria-label="From date"
            />
          </div>

          <div className="flex gap-2">
            <label htmlFor="history-to" className="sr-only">
              To date
            </label>
            <input
              id="history-to"
              type="date"
              value={to}
              onChange={(event) => setTo(event.target.value)}
              className="input"
              aria-label="To date"
            />
            {hasFilters ? (
              <button type="button" className="btn btn-ghost shrink-0 !px-3" onClick={clearFilters}>
                Clear
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {actionError ? (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {actionError}
        </div>
      ) : null}

      {/* Body */}
      <div className="mt-6">
        {loading ? (
          <LoadingState label="Loading scans…" />
        ) : error ? (
          <ErrorState title="Could not load scans" message={error} onRetry={fetchScans} />
        ) : items.length === 0 ? (
          <EmptyState
            title={hasFilters ? 'No scans match your filters' : 'No scans yet'}
            description={
              hasFilters
                ? 'Try a different search term, result or date range.'
                : 'Upload your first chest X-ray to start building your record.'
            }
            action={
              hasFilters ? (
                <button type="button" className="btn btn-secondary" onClick={clearFilters}>
                  Clear filters
                </button>
              ) : (
                <Link to="/scans/new" className="btn btn-primary">
                  Start a new scan
                </Link>
              )
            }
          />
        ) : (
          <div className="card overflow-hidden !p-0">
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50">
                  <tr>
                    {['Patient', 'Details', 'Result', 'Confidence', 'Date', ''].map((heading, index) => (
                      <th
                        key={heading || index}
                        scope="col"
                        className={cx(
                          'px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500',
                          index >= 4 && 'text-right',
                        )}
                      >
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {items.map((scan) => {
                    const id = scan?._id ?? scan?.id
                    const styles = stylesFor(scan?.prediction)
                    return (
                      <tr key={id} className="transition hover:bg-slate-50/70">
                        <td className="px-4 py-3.5">
                          <Link
                            to={`/scans/${id}`}
                            className="font-medium text-slate-800 hover:text-blue-700"
                          >
                            {scan?.patientName || 'Unnamed patient'}
                          </Link>
                          {scan?.isMock ? (
                            <span className="ml-2 inline-block align-middle">
                              <Badge tone="amber">Demo</Badge>
                            </span>
                          ) : null}
                        </td>
                        <td className="px-4 py-3.5 text-slate-500">
                          {scan?.age ?? '—'}
                          {scan?.gender ? ` · ${scan.gender}` : ''}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={cx(
                              'inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset',
                              styles.badge,
                            )}
                          >
                            {classLabel(scan?.prediction)}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 font-medium tabular-nums text-slate-700">
                          {formatPercent(scan?.confidence)}
                        </td>
                        <td className="px-4 py-3.5 text-slate-500">{formatDate(scan?.createdAt)}</td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="flex justify-end gap-1.5">
                            <Link
                              to={`/scans/${id}`}
                              className="btn btn-ghost !px-2.5 !py-1.5 !text-xs"
                            >
                              View
                            </Link>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(scan)}
                              className="btn btn-ghost !px-2.5 !py-1.5 !text-xs text-red-600 hover:!bg-red-50"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <ul className="divide-y divide-slate-100 md:hidden">
              {items.map((scan) => {
                const id = scan?._id ?? scan?.id
                const styles = stylesFor(scan?.prediction)
                return (
                  <li key={id} className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <Link to={`/scans/${id}`} className="font-medium text-slate-800">
                          {scan?.patientName || 'Unnamed patient'}
                        </Link>
                        <p className="mt-0.5 text-xs text-slate-400">{formatDate(scan?.createdAt)}</p>
                      </div>
                      <span
                        className={cx(
                          'shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset',
                          styles.badge,
                        )}
                      >
                        {classLabel(scan?.prediction)}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                      <span>
                        {scan?.age ?? '—'}
                        {scan?.gender ? ` · ${scan.gender}` : ''} · {formatPercent(scan?.confidence)}
                      </span>
                      <span className="flex gap-1.5">
                        {scan?.isMock ? <Badge tone="amber">Demo</Badge> : null}
                        <Link to={`/scans/${id}`} className="btn btn-ghost !px-2 !py-1 !text-xs">
                          View
                        </Link>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(scan)}
                          className="btn btn-ghost !px-2 !py-1 !text-xs text-red-600"
                        >
                          Delete
                        </button>
                      </span>
                    </div>
                  </li>
                )
              })}
            </ul>

            <div className="px-4 pb-4 pt-2">
              <Pagination
                page={page}
                totalPages={totalPages}
                total={total}
                limit={limit}
                noun={plural(total, 'scan')}
                onPageChange={setPage}
                onLimitChange={setLimit}
              />
            </div>
          </div>
        )}
      </div>

      <DisclaimerBanner compact className="mt-5" />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        danger
        loading={deleting}
        title="Delete this scan?"
        message={`“${deleteTarget?.patientName || 'This scan'}” and its X-ray image, result and report will be permanently removed. This cannot be undone.`}
        confirmLabel="Delete scan"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </div>
  )
}
