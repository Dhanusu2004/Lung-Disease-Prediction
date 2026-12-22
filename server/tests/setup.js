// Runs before any test module is loaded, so env.js reads these on require.
process.env.NODE_ENV = 'test'
process.env.MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/lung-disease-prediction-test'
process.env.JWT_SECRET = 'test-secret-key-for-jest-only-0123456789'
process.env.JWT_EXPIRES_IN = '1h'
process.env.CLIENT_ORIGINS = 'http://localhost:5173'
process.env.ML_ENABLED = 'true'
// Pointed at the in-process stub ML service by tests/helpers.js at runtime.
process.env.ML_SERVICE_URL = 'http://127.0.0.1:9'
process.env.UPLOAD_DIR = 'storage/test-uploads'
process.env.LOGIN_RATE_LIMIT = '50'
process.env.LOGIN_RATE_WINDOW = '60'
