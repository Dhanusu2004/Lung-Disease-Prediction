import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { getStats, listScans } from '../api/scans'
import { extractList, extractTotal, getErrorMessage, unwrap } from '../api/helpers'
import { formatDate, formatPercent, plural } from '../utils/formatters'
import { classLabel, stylesFor } from '../utils/prediction'
import { cx } from '../utils/cx'
import LoadingState from '../components/LoadingState'
import ErrorState from '../components/ErrorState'
import EmptyState from '../components/EmptyState'
import StatCard from '../components/StatCard'
import Badge from '../components/Badge'

const ICONS = {
  scans: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4 7V5a2 2 0 0 1 2-2h2m8 0h2a2 2 0 0 1 2 2v2m0 8v2a2 2 0 0 1-2 2h-2M8 21H6a2 2 0 0 1-2-2v-2m3-7a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7 3 2-2-2-2m2 2h-4"
      />
    </svg>
  ),
  flagged: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"
      />
    </svg>
  ),
  recent: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 7v5l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
    </svg>
  ),
}

/**
 * `/api/stats` shape is not fixed, so normalise defensively. If anything is
 * missing, fall back to aggregating from the scans list.
 */
function normalizeStats(payload) {
  const source = payload && typeof payload === 'object' ? payload : {}

  const byClassRaw =
    source.byClass ?? source.results ?? source.byPrediction ?? source.classes ?? source.distribution ?? source.counts ?? {}

  const byClass = {}
  if (Array.isArray(byClassRaw)) {
    byClassRaw.forEach((item) => {
      if (!item || typeof item !== 'object') return
      const key = item.className ?? item.prediction ?? item.name ?? item._id ?? item.label
      const value = item.count ?? item.total ?? item.value ?? item.n ?? 0
      if (key !== undefined && key !== null) byClass[String(key)] = Number(value) || 0
    })
  } else if (typeof byClassRaw === 'object') {
    Object.entries(byClassRaw).forEach(([key, value]) => {
      byClass[key] = Number(value) || 0
    })
  }

  const recentRaw = source.recent ?? source.recentScans ?? source.latest ?? source.scans ?? []
  const totalRaw = source.totalScans ?? source.total ?? source.count ?? source.totalResults ?? 0

  return {
    totalScans: Number.isFinite(Number(totalRaw)) ? Number(totalRaw) : 0,
    byClass,
    recent: Array.isArray(recentRaw) ? recentRaw : [],
  }
}

function isNormalClass(name) {
  const key = String(name).toLowerCase()
  return key.includes('normal') || key.includes('negative') || key.includes('healthy')
}

/** Authenticated dashboard: KPIs, results-by-class chart, recent scans. */
export default function Dashboard() {
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await getStats()
      const normalized = normalizeStats(unwrap(res))

      const needsFallback =
        !normalized.totalScans ||
        Object.keys(normalized.byClass).length === 0 ||
        normalized.recent.length === 0

      if (needsFallback) {
        const listRes = await listScans({ page: 1, limit: 100 })
        const payload = unwrap(listRes)
        const items = extractList(payload)

        if (!normalized.totalScans) normalized.totalScans = extractTotal(payload, items.length)

        if (Object.keys(normalized.byClass).length === 0) {
          items.forEach((scan) => {
            const key = scan?.prediction || 'Unknown'
            normalized.byClass[key] = (normalized.byClass[key] || 0) + 1
          })
        }

        if (normalized.recent.length === 0) normalized.recent = items
      }

      setStats(normalized)
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load your dashboard.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const chartData = useMemo(() => {
    if (!stats) return []
    return Object.entries(stats.byClass)
      .map(([name, count]) => ({ name: classLabel(name), count, raw: name }))
      .filter((row) => row.count > 0)
      .sort((a, b) => b.count - a.count)
  }, [stats])

  const recent = useMemo(() => (stats?.recent ?? []).slice(0, 5), [stats])

  const normalCount = useMemo(
    () => chartData.filter((row) => isNormalClass(row.raw)).reduce((sum, row) => sum + row.count, 0),
    [chartData],
  )
  const abnormalTotal = Math.max(0, (stats?.totalScans ?? 0) - normalCount)

  if (loading) {
    return (
      <div>
        <PageHeader />
        <LoadingState label="Loading your dashboard…" className="mt-6" />
      </div>
    )
  }

  if (error) {
    return (
      <div>
        <PageHeader />
        <ErrorState title="Could not load the dashboard" message={error} onRetry={load} className="mt-6" />
      </div>
    )
  }

  if (!stats || (stats.totalScans === 0 && recent.length === 0)) {
    return (
      <div>
        <PageHeader />
        <EmptyState
          className="mt-6"
          title="No scans yet"
          description="Upload your first chest X-ray to see results, probabilities and trends here."
          action={
            <Link to="/scans/new" className="btn btn-primary">
              Start a new scan
            </Link>
          }
        />
      </div>
    )
  }

  return (
    <div>
      <PageHeader />

      {/* KPIs */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Total scans"
          value={stats.totalScans}
          hint="All screenings recorded"
          tone="blue"
          icon={ICONS.scans}
        />
        <StatCard
          label="Flagged for review"
          value={abnormalTotal}
          hint="Non-normal predictions"
          tone="amber"
          icon={ICONS.flagged}
        />
        <StatCard
          label="Recent results"
          value={recent.length}
          hint="Latest submissions shown below"
          tone="slate"
          icon={ICONS.recent}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        {/* Chart */}
        <section className="card lg:col-span-3" aria-labelledby="chart-heading">
          <div className="flex items-center justify-between gap-3">
            <h2 id="chart-heading" className="text-sm font-semibold text-slate-900">
              Results by class
            </h2>
            <span className="text-xs text-slate-400">{stats.totalScans} total</span>
          </div>

          {chartData.length === 0 ? (
            <EmptyState
              className="mt-4"
              title="No class data yet"
              description="Class breakdowns appear once scans have been analysed."
            />
          ) : (
            <div className="mt-4 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 12, fill: '#64748b' }}
                    tickLine={false}
                    axisLine={{ stroke: '#e2e8f0' }}
                    interval={0}
                    angle={chartData.length > 3 ? -18 : 0}
                    textAnchor={chartData.length > 3 ? 'end' : 'middle'}
                    height={50}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 12, fill: '#64748b' }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(37,99,235,0.06)' }}
                    contentStyle={{
                      borderRadius: 10,
                      border: '1px solid #e2e8f0',
                      fontSize: 12,
                      boxShadow: '0 4px 14px rgba(15,23,42,0.08)',
                    }}
                    formatter={(value) => [`${value} ${plural(value, 'scan')}`, 'Scans']}
                    labelFormatter={(label) => `Class: ${label}`}
                  />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={72}>
                    {chartData.map((row) => (
                      <Cell key={row.raw} fill={stylesFor(row.raw).chart} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Recent */}
        <section className="card lg:col-span-2" aria-labelledby="recent-heading">
          <div className="flex items-center justify-between gap-3">
            <h2 id="recent-heading" className="text-sm font-semibold text-slate-900">
              Recent results
            </h2>
            <Link to="/scans" className="text-xs font-semibold text-blue-600 hover:text-blue-700">
              View all
            </Link>
          </div>

          {recent.length === 0 ? (
            <EmptyState
              className="mt-4"
              title="Nothing here yet"
              description="Your most recent scans will show up here."
              action={
                <Link to="/scans/new" className="btn btn-primary">
                  New scan
                </Link>
              }
            />
          ) : (
            <ul className="mt-3 divide-y divide-slate-100">
              {recent.map((scan) => {
                const styles = stylesFor(scan?.prediction)
                return (
                  <li key={scan?._id ?? scan?.id}>
                    <Link
                      to={`/scans/${scan?._id ?? scan?.id}`}
                      className="group flex items-center justify-between gap-3 py-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-800 group-hover:text-blue-700">
                          {scan?.patientName || 'Unnamed patient'}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-400">{formatDate(scan?.createdAt)}</p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span
                          className={cx(
                            'rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset',
                            styles.badge,
                          )}
                        >
                          {classLabel(scan?.prediction)}
                        </span>
                        <span className="text-xs tabular-nums text-slate-400">
                          {formatPercent(scan?.confidence)}
                          {scan?.isMock ? ' · demo' : ''}
                        </span>
                      </div>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Disclaimer */}
      <p className="mt-6 flex items-center justify-center gap-2 text-center text-xs text-slate-400">
        <Badge tone="blue" dot>
          Screening support
        </Badge>
        Screening support only, not a medical diagnosis. Consult a doctor.
      </p>
    </div>
  )
}

function PageHeader() {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Dashboard</h1>
        <p className="mt-1 text-sm text-slate-500">An overview of your screening activity.</p>
      </div>
      <Link to="/scans/new" className="btn btn-primary">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14M5 12h14" />
        </svg>
        New scan
      </Link>
    </div>
  )
}
