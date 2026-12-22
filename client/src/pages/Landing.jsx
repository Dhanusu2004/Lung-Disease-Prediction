import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

const STEPS = [
  {
    title: 'Enter patient details',
    text: 'Name, age, gender, symptoms and smoking history give the screening clinical context.',
  },
  {
    title: 'Upload the chest X-ray',
    text: 'Drag and drop a JPG or PNG up to 10 MB, check the preview, then submit for analysis.',
  },
  {
    title: 'Read the result',
    text: 'Predicted class, confidence, per-class probabilities, an optional heatmap and a PDF report.',
  },
]

const FEATURES = [
  {
    title: 'Class probabilities',
    text: 'See a probability for every candidate class, not just the top label.',
    icon: 'M4 19V9m5 10V5m5 14v-7m5 7V8',
  },
  {
    title: 'Attention heatmap',
    text: 'When the model returns one, view which regions drove the prediction.',
    icon: 'M3 7V5a2 2 0 0 1 2-2h2m10 0h2a2 2 0 0 1 2 2v2m0 10v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2m3-8a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7 4 3-3-3-3m3 3H9',
  },
  {
    title: 'Downloadable reports',
    text: 'Each scan produces a PDF report you can share with a doctor.',
    icon: 'M14 3v4a1 1 0 0 0 1 1h4M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Zm-4 9 2 2 4-4',
  },
  {
    title: 'Searchable history',
    text: 'Filter by result and date, search by patient, delete what you no longer need.',
    icon: 'M21 21l-4.3-4.3M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z',
  },
]

/** Public landing page: what the app does, how it works, medical disclaimer. */
export default function Landing() {
  const { isAuthenticated } = useAuth()
  const primary = { to: isAuthenticated ? '/dashboard' : '/register' }
  const primaryLabel = isAuthenticated ? 'Go to dashboard' : 'Create an account'

  return (
    <div className="flex min-h-screen flex-col bg-white">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 3c-2.4 0-4.1 1.6-4.9 4-.4 1.4-1.4 2.4-2.3 3.6-.9 1.3-1.5 2.5-1.5 4.1 0 3.2 2.4 5.5 5.4 5.5 1.4 0 2.5-.7 3.3-1.8.8 1.1 1.9 1.8 3.3 1.8 3 0 5.4-2.3 5.4-5.5 0-1.6-.6-2.8-1.5-4.1-.9-1.2-1.9-2.2-2.3-3.6C16.1 4.6 14.4 3 12 3Z"
                />
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 8.5v7M9 12h6" />
              </svg>
            </span>
            <span className="text-sm font-bold tracking-tight text-slate-900 sm:text-base">
              Lung Disease Prediction
            </span>
          </Link>

          <nav aria-label="Account" className="flex items-center gap-2">
            {isAuthenticated ? (
              <Link to="/dashboard" className="btn btn-primary">
                Dashboard
              </Link>
            ) : (
              <>
                <Link to="/login" className="btn btn-ghost hidden sm:inline-flex">
                  Sign in
                </Link>
                <Link to="/register" className="btn btn-primary">
                  Get started
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden bg-gradient-to-b from-blue-50 via-white to-white">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(60%_100%_at_50%_0%,rgba(37,99,235,0.12),transparent)]"
          />
          <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
            <div className="grid items-center gap-12 lg:grid-cols-2">
              <div className="animate-fade-up">
                <span className="inline-flex items-center gap-2 rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-700">
                  <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-blue-600" />
                  AI-assisted chest X-ray screening
                </span>
                <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl lg:text-5xl">
                  Screen chest X-rays in seconds, with a clear trail for the doctor.
                </h1>
                <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
                  Upload a film, add the patient context, and get a predicted class with confidence,
                  per-class probabilities, an attention heatmap and a PDF report — all kept in a
                  searchable archive.
                </p>

                <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                  <Link to={primary.to} className="btn btn-primary px-6 py-3 text-base">
                    {primaryLabel}
                  </Link>
                  {!isAuthenticated ? (
                    <Link to="/login" className="btn btn-secondary px-6 py-3 text-base">
                      Sign in
                    </Link>
                  ) : null}
                </div>

                <div className="mt-6 flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    className="mt-0.5 h-4 w-4 shrink-0 text-blue-700"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"
                    />
                  </svg>
                  <p className="text-sm font-medium leading-relaxed text-blue-900">
                    Screening support only, not a medical diagnosis. Consult a doctor.
                  </p>
                </div>
              </div>

              {/* Decorative mock result card */}
              <div aria-hidden="true" className="animate-fade-up">
                <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl shadow-blue-100/60">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Screening result
                    </span>
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700 ring-1 ring-inset ring-amber-600/20">
                      Demo result
                    </span>
                  </div>

                  <div className="mt-4 flex items-center gap-4">
                    <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-lg bg-slate-900">
                      <div className="absolute inset-0 bg-[radial-gradient(circle_at_35%_40%,#334155,transparent_60%)]" />
                      <div className="absolute inset-0 bg-[radial-gradient(circle_at_65%_45%,#334155,transparent_55%)]" />
                      <span className="absolute inset-x-0 bottom-1 text-center text-[9px] font-medium text-slate-400">
                        CXR
                      </span>
                    </div>
                    <div>
                      <p className="text-sm text-slate-500">Predicted class</p>
                      <p className="text-lg font-bold text-slate-900">Pneumonia</p>
                      <p className="text-sm font-medium text-blue-600">92.4% confidence</p>
                    </div>
                  </div>

                  <div className="mt-4 space-y-2.5">
                    {[
                      { label: 'Pneumonia', value: 92 },
                      { label: 'Normal', value: 5 },
                      { label: 'Tuberculosis', value: 3 },
                    ].map((row) => (
                      <div key={row.label}>
                        <div className="flex justify-between text-xs font-medium text-slate-600">
                          <span>{row.label}</span>
                          <span className="tabular-nums">{row.value}%</span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-blue-500" style={{ width: `${row.value}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <p className="text-xs font-semibold text-slate-700">Suggested next step</p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">
                      See a physician soon — confirm clinically and consider treatment.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* What it does */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              What the app does
            </h2>
            <p className="mt-3 text-slate-600">
              A screening aid that turns a single chest X-ray into a structured, shareable result.
            </p>
          </div>

          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((feature) => (
              <div key={feature.title} className="card">
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-5 w-5">
                    <path strokeLinecap="round" strokeLinejoin="round" d={feature.icon} />
                  </svg>
                </span>
                <h3 className="mt-4 text-sm font-semibold text-slate-900">{feature.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{feature.text}</p>
              </div>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section className="bg-slate-50 py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">How it works</h2>
              <p className="mt-3 text-slate-600">Three steps from film to report.</p>
            </div>

            <ol className="mt-10 grid gap-6 sm:grid-cols-3">
              {STEPS.map((step, index) => (
                <li key={step.title} className="card relative">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">
                    {index + 1}
                  </span>
                  <h3 className="mt-4 text-sm font-semibold text-slate-900">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Medical disclaimer */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl rounded-2xl border border-blue-200 bg-blue-50 p-6 sm:p-8">
            <div className="flex items-start gap-4">
              <span
                aria-hidden="true"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-blue-600 ring-1 ring-inset ring-blue-200"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"
                  />
                </svg>
              </span>
              <div>
                <h2 className="text-base font-bold text-blue-900 sm:text-lg">Medical disclaimer</h2>
                <p className="mt-2 text-sm leading-relaxed text-blue-900">
                  Screening support only, not a medical diagnosis. Consult a doctor.
                </p>
                <p className="mt-3 text-sm leading-relaxed text-blue-800/90">
                  Outputs come from a machine-learning model and can be wrong. They are meant to
                  support — never replace — a qualified clinician&apos;s judgement. Do not use this tool
                  for emergency decisions or to delay seeking care.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-10 text-center">
            <Link to={primary.to} className="btn btn-primary px-6 py-3 text-base">
              {primaryLabel}
            </Link>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p className="max-w-2xl text-sm text-slate-500">
            Screening support only, not a medical diagnosis. Consult a doctor.
          </p>
          <p className="text-xs text-slate-400">© {new Date().getFullYear()} Lung Disease Prediction</p>
        </div>
      </footer>
    </div>
  )
}
