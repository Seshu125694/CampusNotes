const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const rawDatabaseUrl = process.env.DATABASE_URL || '';
const rawClient = (process.env.DB_CLIENT || '').toLowerCase();

function detectDbClient() {
  if (rawClient === 'postgres' || rawClient === 'postgresql' || rawClient === 'pg') {
    return 'postgres';
  }
  if (rawClient === 'mysql') {
    return 'mysql';
  }
  if (rawClient === 'sqlite') {
    return rawDatabaseUrl && /^postgres(ql)?:\/\//i.test(rawDatabaseUrl) ? 'postgres' : 'sqlite';
  }
  if (rawDatabaseUrl && /^postgres(ql)?:\/\//i.test(rawDatabaseUrl)) {
    return 'postgres';
  }
  if (rawDatabaseUrl && /^mysql:\/\//i.test(rawDatabaseUrl)) {
    return 'mysql';
  }
  return 'sqlite';
}

const detectedClient = detectDbClient();
const isLocalPg = !rawDatabaseUrl || /localhost|127\.0\.0\.1/i.test(rawDatabaseUrl);

const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  dbClient: detectedClient,
  databaseUrl: rawDatabaseUrl,
  sqlitePath: process.env.SQLITE_PATH
    ? path.resolve(__dirname, '..', process.env.SQLITE_PATH)
    : path.resolve(__dirname, '..', 'data', 'campusnotes.db'),
  dbHost: process.env.DB_HOST || 'localhost',
  dbPort: Number(process.env.DB_PORT) || (detectedClient === 'postgres' ? 5432 : 3306),
  dbUser: process.env.DB_USER || (detectedClient === 'postgres' ? 'postgres' : 'root'),
  dbPassword: process.env.DB_PASSWORD || '',
  dbName: process.env.DB_NAME || 'campusnotes',
  dbSsl: process.env.DB_SSL === 'true' || (detectedClient === 'postgres' && !isLocalPg && process.env.DB_SSL !== 'false'),
  jwtSecret: process.env.JWT_SECRET || 'campusnotes_dev_secret_change_in_production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || '',
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  allowedOrigins: (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  storageProvider: (process.env.STORAGE_PROVIDER || 'local').toLowerCase(),
  awsRegion: process.env.AWS_REGION || 'us-east-1',
  awsBucketName: process.env.AWS_BUCKET_NAME || '',
  s3Endpoint: process.env.S3_ENDPOINT || '',
  s3ForcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
  pythonAiUrl: process.env.PYTHON_AI_URL || 'http://localhost:8000',
  uploadsDir: path.resolve(__dirname, '..', 'uploads'),
};

module.exports = env;
