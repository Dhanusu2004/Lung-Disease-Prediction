import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { createScan } from '../api/scans'
import { getErrorMessage } from '../api/helpers'
import {
  ACCEPT_LABEL,
  DISCLAIMER,
  MAX_FILE_SIZE,
  MAX_FILE_SIZE_LABEL,
} from '../utils/constants'
import { formatFileSize } from '../utils/formatters'
import { cx } from '../utils/cx'
import FileDropzone from '../components/FileDropzone'
import DisclaimerBanner from '../components/DisclaimerBanner'
import Spinner from '../components/Spinner'

const GENDERS = ['Male', 'Female', 'Other', 'Prefer not to say']
const SMOKING_HISTORY = ['Never smoked', 'Former smoker', 'Current smoker', 'Unknown']

/** Validate a picked file against type + size rules. Returns an error or null. */
function validateFile(file) {
  if (!file) return 'Please choose a chest X-ray image.'
  const type = String(file.type || '').toLowerCase()
  const name = String(file.name || '').toLowerCase()
  const typeOk = type === 'image/jpeg' || type === 'image/png'
  const extOk = name.endsWith('.jpg') || name.endsWith('.jpeg') || name.endsWith('.png')
  if (!typeOk && !extOk) return `Only ${ACCEPT_LABEL} images are supported.`
  if (file.size > MAX_FILE_SIZE) {
    return `Image is ${formatFileSize(file.size)}. The maximum is ${MAX_FILE_SIZE_LABEL}.`
  }
  if (file.size === 0) return 'That file appears to be empty.'
  return null
}

const PHASES = {
  idle: '',
  uploading: 'Uploading the X-ray…',
  analyzing: 'Analysing the image — this can take a moment…',
}

/** New scan: patient details + drag-and-drop X-ray upload. */
export default function NewScan() {
  const navigate = useNavigate()
  const abortRef = useRef(null)

  const [file, setFile] = useState(null)
  const [fileError, setFileError] = useState(null)
  const [phase, setPhase] = useState('idle')
  const [progress, setProgress] = useState(0)
  const [serverError, setServerError] = useState(null)

  const previewUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl) }, [previewUrl])

  useEffect(() => () => abortRef.current?.abort?.(), [])

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    reset,
  } = useForm({
    defaultValues: {
      patientName: '',
      age: '',
      gender: '',
      symptoms: '',
      smokingHistory: '',
    },
    mode: 'onTouched',
  })

  const busy = phase !== 'idle' || isSubmitting

  const handleFile = (nextFile) => {
    const message = validateFile(nextFile)
    setFileError(message)
    setFile(message ? null : nextFile)
    setServerError(null)
  }

  const clearFile = () => {
    setFile(null)
    setFileError(null)
    setProgress(0)
  }

  const onSubmit = async (values) => {
    setServerError(null)

    const fileMessage = validateFile(file)
    if (fileMessage) {
      setFileError(fileMessage)
      return
    }
    setFileError(null)

    const formData = new FormData()
    formData.append('image', file)
    formData.append('patientName', values.patientName.trim())
    formData.append('age', String(values.age))
    formData.append('gender', values.gender)
    formData.append('symptoms', (values.symptoms || '').trim())
    formData.append('smokingHistory', values.smokingHistory)

    setPhase('uploading')
    setProgress(0)

    try {
      const res = await createScan(formData, (event) => {
        if (!event.total) return
        const pct = Math.round((event.loaded * 100) / event.total)
        setProgress(pct)
        setPhase(pct >= 100 ? 'analyzing' : 'uploading')
      })

      setPhase('analyzing')
      setProgress(100)

      const payload = res?.data?.data ?? res?.data ?? {}
      const id = payload?._id ?? payload?.id ?? payload?.scan?._id ?? payload?.scan?.id

      if (id) {
        navigate(`/scans/${id}`, { replace: true })
      } else {
        reset()
        clearFile()
        setServerError('The scan was created but no ID was returned. Check your history for the result.')
        setPhase('idle')
      }
    } catch (error) {
      setServerError(getErrorMessage(error, 'The scan could not be created. Please try again.'))
      setPhase('idle')
      setProgress(0)
    }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">New scan</h1>
        <p className="text-sm text-slate-500">
          Enter the patient context, then upload a chest X-ray for screening.
        </p>
      </div>

      <DisclaimerBanner className="mt-5" />

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-6">
        {/* Patient details */}
        <section className="card" aria-labelledby="patient-details-heading">
          <h2 id="patient-details-heading" className="text-sm font-semibold text-slate-900">
            Patient details
          </h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="patientName" className="label">
                Patient name <span className="text-red-500">*</span>
              </label>
              <input
                id="patientName"
                type="text"
                placeholder="Full name"
                className="input"
                aria-invalid={Boolean(errors.patientName)}
                {...register('patientName', {
                  required: 'Patient name is required.',
                  minLength: { value: 2, message: 'Enter at least 2 characters.' },
                  maxLength: { value: 80, message: 'Name is too long.' },
                })}
              />
              {errors.patientName ? <p className="field-error">{errors.patientName.message}</p> : null}
            </div>

            <div>
              <label htmlFor="age" className="label">
                Age <span className="text-red-500">*</span>
              </label>
              <input
                id="age"
                type="number"
                min="0"
                max="130"
                inputMode="numeric"
                placeholder="e.g. 45"
                className="input"
                aria-invalid={Boolean(errors.age)}
                {...register('age', {
                  required: 'Age is required.',
                  valueAsNumber: false,
                  validate: (value) => {
                    if (value === '' || value === null || value === undefined) return 'Age is required.'
                    const n = Number(value)
                    if (!Number.isFinite(n)) return 'Enter a valid age.'
                    if (!Number.isInteger(n)) return 'Age must be a whole number.'
                    if (n < 0 || n > 130) return 'Age must be between 0 and 130.'
                    return true
                  },
                })}
              />
              {errors.age ? <p className="field-error">{errors.age.message}</p> : null}
            </div>

            <div>
              <label htmlFor="gender" className="label">
                Gender <span className="text-red-500">*</span>
              </label>
              <select
                id="gender"
                className="input"
                aria-invalid={Boolean(errors.gender)}
                {...register('gender', { required: 'Please select a gender.' })}
              >
                <option value="">Select…</option>
                {GENDERS.map((gender) => (
                  <option key={gender} value={gender}>
                    {gender}
                  </option>
                ))}
              </select>
              {errors.gender ? <p className="field-error">{errors.gender.message}</p> : null}
            </div>

            <div>
              <label htmlFor="smokingHistory" className="label">
                Smoking history <span className="text-red-500">*</span>
              </label>
              <select
                id="smokingHistory"
                className="input"
                aria-invalid={Boolean(errors.smokingHistory)}
                {...register('smokingHistory', { required: 'Please select a smoking history.' })}
              >
                <option value="">Select…</option>
                {SMOKING_HISTORY.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
              {errors.smokingHistory ? (
                <p className="field-error">{errors.smokingHistory.message}</p>
              ) : null}
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="symptoms" className="label">
                Symptoms <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <textarea
                id="symptoms"
                rows={3}
                placeholder="e.g. persistent cough, fever, chest pain, shortness of breath"
                className="input resize-y"
                {...register('symptoms', { maxLength: { value: 1000, message: 'Keep symptoms under 1000 characters.' } })}
              />
              {errors.symptoms ? <p className="field-error">{errors.symptoms.message}</p> : null}
            </div>
          </div>
        </section>

        {/* Image */}
        <section className="card" aria-labelledby="image-heading">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="image-heading" className="text-sm font-semibold text-slate-900">
              Chest X-ray image <span className="text-red-500">*</span>
            </h2>
            <span className="text-xs text-slate-400">
              {ACCEPT_LABEL}, max {MAX_FILE_SIZE_LABEL}
            </span>
          </div>

          <div className="mt-4">
            <FileDropzone
              id="xray-upload"
              file={file}
              previewUrl={previewUrl}
              onSelect={handleFile}
              onRemove={clearFile}
              error={fileError}
              disabled={busy}
            />
          </div>
        </section>

        {/* Progress / errors */}
        {phase !== 'idle' ? (
          <div
            aria-live="polite"
            className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-4"
          >
            <div className="flex items-center justify-between gap-3">
              <p className="flex items-center gap-2 text-sm font-medium text-blue-900">
                <Spinner size="sm" />
                {phase === 'analyzing' && progress >= 100
                  ? PHASES.analyzing
                  : PHASES[phase] || PHASES.uploading}
              </p>
              <span className="text-sm font-semibold tabular-nums text-blue-700">
                {phase === 'analyzing' ? '100%' : `${progress}%`}
              </span>
            </div>
            <div
              className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-blue-100"
              role="progressbar"
              aria-valuenow={phase === 'analyzing' ? 100 : progress}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Upload progress"
            >
              <div
                className="h-full rounded-full bg-blue-600 transition-[width] duration-300"
                style={{ width: `${phase === 'analyzing' ? 100 : progress}%` }}
              />
            </div>
            {phase === 'analyzing' ? (
              <p className="mt-2 text-xs text-blue-700/80">
                The image has been uploaded. Waiting for the model to finish.
              </p>
            ) : null}
          </div>
        ) : null}

        {serverError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-700"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              className="mt-0.5 h-4 w-4 shrink-0"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"
              />
            </svg>
            <span>{serverError}</span>
          </div>
        ) : null}

        {/* Actions */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <DisclaimerBanner compact />
          <div className="flex gap-3">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => navigate(-1)}
              disabled={busy}
            >
              Cancel
            </button>
            <button
              type="submit"
              className={cx('btn btn-primary min-w-[10rem]')}
              disabled={busy}
            >
              {busy ? (
                <>
                  <Spinner size="sm" />
                  {phase === 'analyzing' ? 'Analysing…' : 'Submitting…'}
                </>
              ) : (
                'Run screening'
              )}
            </button>
          </div>
        </div>

        <p className="sr-only">{DISCLAIMER}</p>
      </form>
    </div>
  )
}
