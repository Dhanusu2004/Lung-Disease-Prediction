/**
 * Helpers for reading prediction labels. The backend's exact class names are not
 * fixed, so detection is keyword based with a neutral fallback.
 */

function detectKind(prediction) {
  const s = String(prediction ?? '').toLowerCase()
  if (s.includes('tuber')) return 'tuberculosis'
  if (s.includes('pneum')) return 'pneumonia'
  if (s.includes('normal') || s.includes('negative') || s.includes('healthy') || s.includes('no finding')) {
    return 'normal'
  }
  return 'other'
}

/** Normalised display label for a prediction string. */
export function classLabel(prediction) {
  const raw = String(prediction ?? '').trim()
  if (!raw) return 'Unknown'
  return raw
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

/** Tailwind tone for a prediction, used by badges, bars and chart cells. */
export function classTone(prediction) {
  switch (detectKind(prediction)) {
    case 'normal':
      return 'emerald'
    case 'pneumonia':
      return 'amber'
    case 'tuberculosis':
      return 'red'
    default:
      return 'slate'
  }
}

const TONE_STYLES = {
  emerald: {
    badge: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
    text: 'text-emerald-600',
    bar: 'bg-emerald-500',
    chart: '#10b981',
  },
  amber: {
    badge: 'bg-amber-50 text-amber-700 ring-amber-600/20',
    text: 'text-amber-600',
    bar: 'bg-amber-500',
    chart: '#f59e0b',
  },
  red: {
    badge: 'bg-red-50 text-red-700 ring-red-600/20',
    text: 'text-red-600',
    bar: 'bg-red-500',
    chart: '#ef4444',
  },
  slate: {
    badge: 'bg-slate-100 text-slate-700 ring-slate-600/20',
    text: 'text-slate-600',
    bar: 'bg-slate-500',
    chart: '#64748b',
  },
}

export function toneStyles(tone) {
  return TONE_STYLES[tone] ?? TONE_STYLES.slate
}

/** Convenience: badge/text/bar/chart styles straight from a prediction string. */
export function stylesFor(prediction) {
  return toneStyles(classTone(prediction))
}

/**
 * Suggested next step derived from the predicted class and its confidence.
 * The API does not return a next step, so it is composed client-side.
 */
export function suggestNextStep(prediction, confidence) {
  const kind = detectKind(prediction)
  const conf = Number(confidence)
  const lowConfidence = Number.isFinite(conf) && conf < 0.6

  const base = {
    normal: {
      level: 'routine',
      title: 'Routine follow-up',
      text: 'No urgent signs were flagged. Keep to your regular screening schedule and mention any new symptoms to your doctor.',
    },
    pneumonia: {
      level: 'soon',
      title: 'See a physician soon',
      text: 'The pattern is consistent with pneumonia, which often needs clinical assessment and may require treatment. Book an appointment with your doctor.',
    },
    tuberculosis: {
      level: 'urgent',
      title: 'Urgent specialist referral',
      text: 'The pattern raises a tuberculosis concern. Arrange confirmatory testing (sputum or PCR) with a specialist without delay.',
    },
    other: {
      level: 'review',
      title: 'Discuss with a doctor',
      text: 'The finding does not map to a known class. Share this report with a radiologist or physician for interpretation.',
    },
  }[kind]

  if (lowConfidence) {
    return {
      ...base,
      title: `${base.title} (low confidence)`,
      text: `Model confidence is below 60%, so treat this output as preliminary. ${base.text}`,
    }
  }

  return base
}
