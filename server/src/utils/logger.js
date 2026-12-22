/** Small request logger used outside production. */
function requestLogger(req, res, next) {
  if (process.env.NODE_ENV === 'test') return next()
  const start = process.hrtime.bigint()
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - start) / 1e6
    // eslint-disable-next-line no-console
    console.log(`${req.method} ${req.originalUrl} -> ${res.statusCode} (${ms.toFixed(1)}ms)`)
  })
  next()
}

module.exports = { requestLogger }
