import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { deleteScan, downloadScanReport, fetchScanImage, getScan } from '../api/scans'
import { getErrorMessage, unwrap } from '../api/helpers'
import { formatDate, formatConfidence } from '../utils/formatters'
import { classLabel, classTone, suggestNextStep, stylesFor } from '../utils/prediction'
import { DISCLAIMER } from '../utils/constants'
import { cx } from '../utils/cx'
import LoadingState from '../components/LoadingState'
import ErrorState from '../components/ErrorState'
import Badge from '../components/Badge'
import DisclaimerBanner from '../components/DisclaimerBanner'
import ProbabilityBar from '../components/ProbabilityBar'
import ConfirmModal from '../components/ConfirmModal'
import Spinner from '../components/Spinner'

const NEXT_STEP_STYLES = {
  routine: { chip: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20', label: 'Routine' },
  soon: { chip: 'bg-amber-50 text-amber-700 ring-amber-600/20', label: 'See a doctor soon' },
  urgent: { chip: 'bg-red-50 text-red-700 ring-red-600/20', label: 'Urgent' },
  review: { chip: 'bg-blue-50 text-blue-700 ring-blue-600/20', label: 'Review' },
}

function asDataUrl(value) {
  if (typeof value !== 'string' || !value) return null
  if (value.startsWith('data:')) return value
  if (/^https?:\/\//i.test(value)) return value
  // Raw base64 from the API
  if (value.length > 100 && !value.includes(' ')) {
    return `data:image/png;base64,${value}`
  }
  return null
}

/** Result page: image, prediction, probabilities, heatmap, next step, PDF. */
export default function Result() {
  const { id } = useParams()
  const navigate = useNavigate()

  const [scan, setScan] = useState(null)
  const [imageUrl, setImageUrl] = useState(null)
  const [imageLoading, setImageLoading] = useState(true)
  const [imageError, setImageError] = useState(null)
  const [loadError, setLoadError] = useState(null)
  const [loading, setLoading] = useState(true)

  const [reportState, setReportState] = useState('idle') // idle | loading | error
  const [reportError, setReportError] = useState(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const res = await getScan(id)
      const payload = unwrap(res)
      const found = payload?.scan ?? payload
      if (!found || typeof found !== 'object' || !(found._id || found.id || found.prediction)) {
        throw new Error('This scan could not be found.')
      }
      setScan(found)
    } catch (error) {
      setLoadError(getErrorMessage(error, 'Could not load this scan.'))
    } finally {
      setLoading(false)
    }
  }, [id])

  // Fetch the X-ray with the auth token -> object URL (revoked on cleanup).
  useEffect(() => {
    let cancelled = false
    let objectUrl = null

    setImageUrl(null)
    setImageLoading(true)
    setImageError(null)

    const direct = scan?.image ?? scan?.imageUrl ?? scan?.xray ?? null
    const directUrl = asDataUrl(direct)

    if (directUrl) {
      setImageUrl(directUrl)
      setImageLoading(false)
      return undefined
    }

    fetchScanImage(id)
      .then((url) => {
        if (cancelled) {
          URL.revokeObjectURL(url)
          return
        }
        objectUrl = url
        setImageUrl(url)
      })
      .catch(() => {
        if (!cancelled) setImageError('The X-ray image could not be loaded.')
      })
      .finally(() => {
        if (!cancelled) setImageLoading(false)
      })

    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [id, scan?.image, scan?.imageUrl, scan?.xray])

  useEffect(() => {
    load()
  }, [load])

  const probabilities = useMemo(() => {
    const source = scan?.probabilities
    if (!source || typeof source !== 'object') return []
    return Object.entries(source)
      .map(([name, value]) => ({ name: classLabel(name), raw: name, value: Number(value) }))
      .filter((row) => Number.isFinite(row.value))
      .sort((a, b) => b.value - a.value)
  }, [scan])

  const heatmapUrl = useMemo(() => asDataUrl(scan?.heatmap), [scan?.heatmap])

  const nextStep = useMemo(
    () => (scan ? suggestNextStep(scan.prediction, scan.confidence) : null),
    [scan],
  )

  const predictedTone = scan ? classTone(scan.prediction) : 'slate'
  const predictedStyles = scan ? stylesFor(scan.prediction) : stylesFor(null)

  const handleDownloadReport = async () => {
    setReportState('loading')
    setReportError(null)
    const safeName = String(scan?.patientName || 'scan').replace(/[^\w-]+/g, '-').slice(0, 40)
    try {
      await downloadScanReport(id, `${safeName}-${id}-report.pdf`)
      setReportState('idle')
    } catch (error) {
      setReportState('error')
      setReportError(getErrorMessage(error, 'The report could not be downloaded.'))
    }
  }

  const handleDelete = async () => {
    setDeleting(true)
    try {
      await deleteScan(id)
      navigate('/scans', { replace: true })
    } catch (error) {
      setDeleting(false)
      setDeleteOpen(false)
      setLoadError(getErrorMessage(error, 'The scan could not be deleted.'))
    }
  }

  if (loading) {
    return <LoadingState label="Loading scan result…" />
  }

  if (loadError && !scan) {
    return (
      <div className="mx-auto max-w-3xl">
        <ErrorState title="Could not load this scan" message={loadError} onRetry={load} />
        <div className="mt-4 text-center">
          <Link to="/scans" className="btn btn-secondary">
            Back to history
          </Link>
        </div>
      </div>
    )
  }

  if (!scan) return null

  const stepStyle = NEXT_STEP_STYLES[nextStep?.level] ?? NEXT_STEP_STYLES.review
  const confidencePct = Number(scan.confidence)
  const confidenceTone =
    !Number.isFinite(confidencePct) || confidencePct >= 0.8
      ? 'text-blue-700'
      : confidencePct >= 0.6
        ? 'text-amber-600'
        : 'text-red-600'

  return (
    <div className="mx-auto max-w-6xl">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {scan.patientName || 'Unnamed patient'}
            </h1>
            {scan.isMock ? (
              <Badge tone="amber" dot>
                Demo result
              </Badge>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {formatDate(scan.createdAt)}
            {scan.age !== undefined && scan.age !== null && scan.age !== '' ? ` · Age ${scan.age}` : ''}
            {scan.gender ? ` · ${scan.gender}` : ''}
            {scan.smokingHistory ? ` · ${scan.smokingHistory}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link to="/scans" className="btn btn-secondary">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
            History
          </Link>
          <button type="button" className="btn btn-secondary" onClick={() => setDeleteOpen(true)}>
            Delete
          </button>
        </div>
      </div>

      {loadError ? (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {loadError}
        </div>
      ) : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {/* Images */}
        <section className="card" aria-labelledby="image-heading">
          <div className="flex items-center justify-between gap-3">
            <h2 id="image-heading" className="text-sm font-semibold text-slate-900">
              {heatmapUrl ? 'Image & heatmap' : 'Chest X-ray'}
            </h2>
            {scan.isMock ? <Badge tone="amber">Demo result</Badge> : null}
          </div>

          <div className={cx('mt-4 grid gap-4', heatmapUrl && 'sm:grid-cols-2')}>
            <figure>
              <div className="relative flex aspect-square items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-900">
                {imageLoading ? (
                  <Spinner size="lg" label="Loading image…" className="absolute inset-0 text-slate-400" />
                ) : imageUrl && !imageError ? (
                  <img
                    src={imageUrl}
                    alt={`Chest X-ray for ${scan.patientName || 'patient'}`}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <div className="px-6 text-center">
                    <p className="text-sm font-medium text-slate-300">
                      {imageError || 'No image available.'}
                    </p>
                    <button type="button" className="btn btn-secondary mt-3 !py-2 text-xs" onClick={load}>
                      Retry
                    </button>
                  </div>
                )}
              </div>
              <figcaption className="mt-2 text-center text-xs text-slate-400">Chest X-ray</figcaption>
            </figure>

            {heatmapUrl ? (
              <figure>
                <div className="relative flex aspect-square items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-900">
                  <img
                    src={heatmapUrl}
                    alt="Attention heatmap highlighting the regions that influenced the prediction"
                    className="h-full w-full object-contain"
                  />
                </div>
                <figcaption className="mt-2 text-center text-xs text-slate-400">
                  Attention heatmap
                </figcaption>
              </figure>
            ) : null}
          </div>

          {scan.symptoms ? (
            <div className="mt-4 rounded-lg bg-slate-50 p-3.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Symptoms</p>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{scan.symptoms}</p>
            </div>
          ) : null}
        </section>

        {/* Result */}
        <div className="space-y-6">
          {/* Prediction */}
          <section className="card" aria-labelledby="prediction-heading">
            <h2 id="prediction-heading" className="text-sm font-semibold text-slate-900">
              Screening result
            </h2>

            <div className="mt-4 flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                  Predicted class
                </p>
                <p className={cx('mt-1 text-2xl font-bold', predictedStyles.text)}>
                  {classLabel(scan.prediction)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Confidence</p>
                <p className={cx('mt-1 text-2xl font-bold tabular-nums', confidenceTone)}>
                  {formatConfidence(scan.confidence)}
                </p>
              </div>
            </div>

            {probabilities.length > 0 ? (
              <div className="mt-5">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Probability per class
                </h3>
                <div className="mt-2.5 space-y-2">
                  {probabilities.map((row) => (
                    <ProbabilityBar
                      key={row.raw}
                      label={row.name}
                      value={row.value}
                      highlight={classLabel(scan.prediction) === row.name}
                      tone={stylesFor(row.raw).chart === '#10b981' ? 'emerald' : stylesFor(row.raw).chart === '#f59e0b' ? 'amber' : stylesFor(row.raw).chart === '#ef4444' ? 'red' : 'blue'}
                    />
                  ))}
                </div>
              </div>
            ) : (
              <p className="mt-4 text-sm text-slate-500">No per-class probabilities were returned.</p>
            )}

            <div className="mt-5 flex items-center gap-3 text-xs text-slate-400">
              <Badge tone={predictedTone === 'slate' ? 'slate' : predictedTone}>
                {classLabel(scan.prediction)}
              </Badge>
              <span>Model output · {scan.isMock ? 'demo data' : 'analytical result'}</span>
            </div>
          </section>

          {/* Next step */}
          {nextStep ? (
            <section className="card" aria-labelledby="next-step-heading">
              <div className="flex items-center justify-between gap-3">
                <h2 id="next-step-heading" className="text-sm font-semibold text-slate-900">
                  Suggested next step
                </h2>
                <span
                  className={cx(
                    'rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset',
                    stepStyle.chip,
                  )}
                >
                  {stepStyle.label}
                </span>
              </div>
              <p className="mt-3 text-sm font-medium text-slate-800">{nextStep.title}</p>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{nextStep.text}</p>
            </section>
          ) : null}

          {/* Report */}
          <section className="card" aria-labelledby="report-heading">
            <h2 id="report-heading" className="text-sm font-semibold text-slate-900">
              Report
            </h2>
            <p className="mt-1.5 text-sm text-slate-500">
              Download a PDF containing the patient details, prediction and probabilities.
            </p>

            <button
              type="button"
              onClick={handleDownloadReport}
              disabled={reportState === 'loading'}
              className="btn btn-primary mt-4 w-full"
            >
              {reportState === 'loading' ? (
                <>
                  <Spinner size="sm" />
                  Preparing report…
                </>
              ) : (
                <>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v12m0 0-4-4m4 4 4-4M5 19h14" />
                  </svg>
                  Download PDF report
                </>
              )}
            </button>

            {reportState === 'error' && reportError ? (
              <p role="alert" className="mt-3 text-sm text-red-600">
                {reportError}
              </p>
            ) : null}

            <DisclaimerBanner compact className="mt-3" />
          </section>
        </div>
      </div>

      {/* Standing disclaimer */}
      <div className="mt-6">
        <DisclaimerBanner />
      </div>
      <p className="mt-3 text-center text-xs text-slate-400">{DISCLAIMER}</p>

      <ConfirmModal
        open={deleteOpen}
        danger
        loading={deleting}
        title="Delete this scan?"
        message="The scan, its X-ray image and its report will be permanently removed. This cannot be undone."
        confirmLabel="Delete scan"
        onCancel={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
      />
    </div>
  )
}
