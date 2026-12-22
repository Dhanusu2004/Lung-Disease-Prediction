const PDFDocument = require('pdfkit')
const { DISCLAIMER } = require('../constants')

const BLUE = '#2563eb'
const SLATE = '#334155'
const MUTED = '#64748b'
const LIGHT = '#e2e8f0'

function pct(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return '—'
  return `${(n * 100).toFixed(1)}%`
}

function when(iso) {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString()
}

function row(doc, label, value, y) {
  doc.font('Helvetica').fontSize(9).fillColor(MUTED).text(label, 50, y, { width: 140 })
  doc.font('Helvetica-Bold').fontSize(10).fillColor(SLATE).text(String(value ?? '—'), 200, y - 1, {
    width: 345,
  })
}

/**
 * Build the screening report PDF as a Buffer.
 * Content mirrors what the Result page shows so the two never disagree.
 */
function buildReport(scan, user) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: 'Screening report' } })
    const chunks = []

    doc.on('data', (c) => chunks.push(c))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)

    // Header
    doc.rect(0, 0, doc.page.width, 96).fill(BLUE)
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(18).text('Lung Disease Prediction', 50, 34)
    doc.font('Helvetica').fontSize(10).fillColor('#dbeafe').text('Chest X-ray screening report', 50, 60)
    doc
      .font('Helvetica-Bold')
      .fontSize(10)
      .fillColor('#ffffff')
      .text(scan.isMock ? 'DEMO RESULT' : 'SCREENING RESULT', 400, 40, { width: 145, align: 'right' })

    let y = 130

    // Patient
    doc.font('Helvetica-Bold').fontSize(12).fillColor(SLATE).text('Patient', 50, y)
    y += 20
    row(doc, 'Name', scan.patientName, y)
    y += 22
    row(doc, 'Age', scan.age, y)
    y += 22
    row(doc, 'Gender', scan.gender, y)
    y += 22
    row(doc, 'Smoking history', scan.smokingHistory, y)
    y += 22
    row(doc, 'Symptoms', scan.symptoms || 'None reported', y)
    y += 34

    // Result
    doc.moveTo(50, y).lineTo(545, y).lineWidth(1).strokeColor(LIGHT).stroke()
    y += 20
    doc.font('Helvetica-Bold').fontSize(12).fillColor(SLATE).text('Screening result', 50, y)
    y += 24
    row(doc, 'Predicted class', scan.prediction, y)
    y += 24
    row(doc, 'Confidence', pct(scan.confidence), y)
    y += 34

    // Probabilities
    doc.font('Helvetica-Bold').fontSize(12).fillColor(SLATE).text('Probability per class', 50, y)
    y += 24

    const probs = scan.probabilities instanceof Map ? Object.fromEntries(scan.probabilities) : scan.probabilities || {}
    const entries = Object.entries(probs).sort((a, b) => b[1] - a[1])

    if (entries.length === 0) {
      doc.font('Helvetica').fontSize(10).fillColor(MUTED).text('No probabilities returned.', 50, y)
      y += 20
    } else {
      entries.forEach(([label, value]) => {
        doc.font('Helvetica').fontSize(10).fillColor(SLATE).text(label, 50, y, { width: 220 })

        const barX = 280
        const barW = 200
        const fillW = Math.max(0, Math.min(1, Number(value) || 0)) * barW

        doc.rect(barX, y + 2, barW, 8).fill('#f1f5f9')
        if (fillW > 0) doc.rect(barX, y + 2, fillW, 8).fill(BLUE)

        doc.font('Helvetica-Bold').fontSize(10).fillColor(SLATE).text(pct(value), 495, y, {
          width: 50,
          align: 'right',
        })
        y += 24
      })
      y += 10
    }

    // Meta
    doc.moveTo(50, y).lineTo(545, y).lineWidth(1).strokeColor(LIGHT).stroke()
    y += 18
    row(doc, 'Scanned', when(scan.createdAt), y)
    y += 22
    row(doc, 'Scan ID', String(scan._id), y)
    y += 22
    row(doc, 'Report generated', when(new Date().toISOString()), y)
    y += 22
    row(doc, 'Generated for', user?.name || '—', y)
    y += 36

    // Disclaimer
    const boxTop = y
    doc.roundedRect(50, boxTop, 495, 56, 6).fill('#eff6ff')
    doc.rect(50, boxTop, 4, 56).fill(BLUE)
    doc.font('Helvetica-Bold').fontSize(9).fillColor(BLUE).text('IMPORTANT', 66, boxTop + 10)
    doc.font('Helvetica').fontSize(9).fillColor('#1e40af').text(DISCLAIMER, 66, boxTop + 24, {
      width: 465,
      lineGap: 2,
    })

    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor(MUTED)
      .text(
        'This report was produced by a machine-learning model and is intended as screening support only. It is not a medical diagnosis.',
        50,
        doc.page.height - 70,
        { width: 495, align: 'center' },
      )

    doc.end()
  })
}

module.exports = { buildReport }
