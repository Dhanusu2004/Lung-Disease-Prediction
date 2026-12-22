import { DISCLAIMER } from '../utils/constants'

/** Site footer carrying the standing medical disclaimer. */
export default function Footer() {
  return (
    <footer className="mt-auto border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
          <div className="max-w-xl">
            <p className="text-sm font-semibold text-slate-800">Lung Disease Prediction</p>
            <p className="mt-2 text-sm leading-relaxed text-slate-500">
              An AI-assisted chest X-ray screening tool for clinical support. {DISCLAIMER}
            </p>
          </div>
          <p className="text-xs text-slate-400 md:text-right">
            © {new Date().getFullYear()} Lung Disease Prediction
            <br />
            Not a substitute for professional medical advice.
          </p>
        </div>
      </div>
    </footer>
  )
}
