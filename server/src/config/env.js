const path = require('path')
const dotenv = require('dotenv')
const { z } = require('zod')

// Load .env once, from the server root regardless of cwd.
dotenv.config({ path: path.join(__dirname, '..', '..', '.env') })

const booleanish = (defaultValue) =>
  z
    .string()
    .optional()
    .transform((v) => (v === undefined || v === '' ? defaultValue : !['false', '0', 'no', 'off'].includes(String(v).toLowerCase())))

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGO_URI: z.string().min(1, 'MONGO_URI is required'),
  JWT_SECRET: z
    .string()
    .min(16, 'JWT_SECRET must be at least 16 characters')
    .default(''),
  JWT_EXPIRES_IN: z.string().default('7d'),
  CLIENT_ORIGINS: z.string().default('http://localhost:5173,http://localhost:5174,http://localhost:4173,http://127.0.0.1:5173'),
  ML_SERVICE_URL: z.string().default('http://localhost:8000'),
  ML_ENABLED: booleanish(true),
  UPLOAD_DIR: z.string().default('storage/uploads'),
  LOGIN_RATE_LIMIT: z.coerce.number().int().positive().default(10),
  LOGIN_RATE_WINDOW: z.coerce.number().int().positive().default(900),
})

const parsed = schema.safeParse(process.env)

if (!parsed.success) {
  const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n')
  // Fail fast and loudly: a missing secret must never boot the server.
  console.error('\nInvalid environment configuration:\n' + issues)
  console.error('\nCopy .env.example to .env and fill in the required values.\n')
  process.exit(1)
}

const env = parsed.data

if (env.NODE_ENV !== 'test' && (!env.JWT_SECRET || env.JWT_SECRET.includes('change-me'))) {
  if (env.NODE_ENV === 'production') {
    console.error('\nJWT_SECRET must be set to a strong random value in production.\n')
    process.exit(1)
  }
  console.warn('\n[warn] JWT_SECRET is using a development placeholder. Set a real one in .env.\n')
}

/** Resolved, absolute path to the non-public upload directory. */
const UPLOAD_DIR = path.isAbsolute(env.UPLOAD_DIR)
  ? env.UPLOAD_DIR
  : path.join(__dirname, '..', '..', env.UPLOAD_DIR)

module.exports = {
  env: { ...env, UPLOAD_DIR },
  isProd: env.NODE_ENV === 'production',
  isTest: env.NODE_ENV === 'test',
  corsOrigins: env.CLIENT_ORIGINS.split(',')
    .map((s) => s.trim())
    .filter(Boolean),
}
