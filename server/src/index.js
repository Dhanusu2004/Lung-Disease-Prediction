const mongoose = require('mongoose')
const { env } = require('./config/env')
const { createApp } = require('./app')

async function start() {
  const app = createApp()

  await mongoose.connect(env.MONGO_URI)
  // eslint-disable-next-line no-console
  console.log(`✓ connected to MongoDB`)

  const server = app.listen(env.PORT, () => {
    // eslint-disable-next-line no-console
    console.log(`✓ API listening on http://localhost:${env.PORT}`)
    // eslint-disable-next-line no-console
    console.log(`✓ ML service: ${env.ML_SERVICE_URL} (enabled: ${env.ML_ENABLED})`)
  })

  const shutdown = async (signal) => {
    // eslint-disable-next-line no-console
    console.log(`\n${signal} received, shutting down…`)
    server.close(async () => {
      await mongoose.connection.close()
      process.exit(0)
    })
    // Failsafe if a connection hangs.
    setTimeout(() => process.exit(1), 10000).unref()
  }

  process.on('SIGINT', () => shutdown('SIGINT'))
  process.on('SIGTERM', () => shutdown('SIGTERM'))
}

start().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('Failed to start server:', err.message)
  process.exit(1)
})
