import { useRef, useState } from 'react'
import { ACCEPT_LABEL, MAX_FILE_SIZE_LABEL } from '../utils/constants'
import { formatFileSize } from '../utils/formatters'
import { cx } from '../utils/cx'

/**
 * Drag-and-drop X-ray upload with a preview, replace/remove controls and
 * client-side validation. The parent owns the File; this only reports it.
 */
export default function FileDropzone({
  file,
  previewUrl,
  onSelect,
  onRemove,
  error,
  disabled = false,
  id = 'xray-upload',
}) {
  const inputRef = useRef(null)
  const [dragging, setDragging] = useState(false)

  const handleFiles = (fileList) => {
    const picked = fileList?.[0]
    if (picked && onSelect) onSelect(picked)
  }

  const onDrop = (event) => {
    event.preventDefault()
    setDragging(false)
    if (disabled) return
    handleFiles(event.dataTransfer.files)
  }

  const openPicker = () => {
    if (!disabled && !file) inputRef.current?.click()
  }

  return (
    <div>
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled}
        onClick={openPicker}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            openPicker()
          }
        }}
        onDragOver={(event) => {
          event.preventDefault()
          if (!disabled) setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cx(
          'relative overflow-hidden rounded-xl border-2 border-dashed transition focus:outline-none focus:ring-2 focus:ring-blue-200',
          dragging && !disabled ? 'border-blue-500 bg-blue-50' : 'border-slate-300 bg-slate-50',
          !file && !disabled && 'cursor-pointer hover:border-blue-400 hover:bg-blue-50/60',
          disabled && 'cursor-not-allowed opacity-60',
          error && 'border-red-300 bg-red-50/40',
        )}
      >
        {file && previewUrl ? (
          <div className="flex flex-col items-center gap-4 p-4 sm:flex-row sm:items-start">
            <div className="relative shrink-0">
              <img
                src={previewUrl}
                alt="X-ray preview"
                className="h-40 w-40 rounded-lg border border-slate-200 bg-slate-900 object-contain sm:h-32 sm:w-32"
              />
            </div>
            <div className="min-w-0 flex-1 text-left">
              <p className="truncate text-sm font-semibold text-slate-800">{file.name}</p>
              <p className="mt-0.5 text-xs text-slate-500">
                {formatFileSize(file.size)} · {file.type || 'image'} · ready to upload
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={(event) => {
                    event.stopPropagation()
                    inputRef.current?.click()
                  }}
                  className="btn btn-secondary !px-3 !py-2 text-xs"
                >
                  Replace image
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={(event) => {
                    event.stopPropagation()
                    onRemove?.()
                  }}
                  className="btn btn-ghost !px-3 !py-2 text-xs text-red-600 hover:!bg-red-50"
                >
                  Remove
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
            <span
              aria-hidden="true"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-100 text-blue-600"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-5 w-5">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 16V4m0 0L8 8m4-4 4 4M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"
                />
              </svg>
            </span>
            <p className="text-sm font-semibold text-slate-700">
              {dragging ? 'Drop the image here' : 'Drag & drop a chest X-ray'}
            </p>
            <p className="text-xs text-slate-500">
              or <span className="font-semibold text-blue-600">browse files</span> — {ACCEPT_LABEL}, max{' '}
              {MAX_FILE_SIZE_LABEL}
            </p>
          </div>
        )}

        <input
          ref={inputRef}
          id={id}
          type="file"
          accept="image/jpeg,image/png,.jpg,.jpeg,.png"
          className="sr-only"
          disabled={disabled}
          onChange={(event) => {
            handleFiles(event.target.files)
            event.target.value = ''
          }}
        />
      </div>

      {error ? (
        <p role="alert" className="field-error">
          {error}
        </p>
      ) : null}
    </div>
  )
}
