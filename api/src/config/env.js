import crypto from 'crypto';
import 'dotenv/config';

const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production' || Boolean(process.env.VERCEL);
const hasConfiguredJwtSecret = Boolean(process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 16);
const jwtSecret =
  process.env.JWT_SECRET ||
  (isProduction ? crypto.randomBytes(32).toString('hex') : 'dev-only-insecure-secret-change-in-prod');

if (isProduction && !hasConfiguredJwtSecret) {
  console.warn(
    '[RoadRakshak API] JWT_SECRET is missing or < 16 chars in production; using an ephemeral per-instance secret.'
  );
}

export const env = {
  port: Number(process.env.PORT || 5000),
  nodeEnv,
  isProduction,
  logLevel: process.env.LOG_LEVEL || (nodeEnv === 'test' ? 'silent' : 'info'),
  mongoUri: process.env.MONGO_URI || (isProduction ? '' : 'mongodb://localhost:27017/roadrakshak'),
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  aiServiceUrl: (process.env.AI_SERVICE_URL || (isProduction ? '' : 'http://127.0.0.1:8000')).replace(/\/+$/, ''),
  aiTimeoutMs: Number(process.env.AI_TIMEOUT_MS || 8000),
  aiRetryTimeoutMs: Number(process.env.AI_RETRY_TIMEOUT_MS || 4000),
  corsOrigin: process.env.CORS_ORIGIN || '*',
  uploadDir: process.env.UPLOAD_DIR || (process.env.VERCEL ? '/tmp/uploads' : 'uploads'),
  maxImageSizeBytes: Number(process.env.MAX_IMAGE_SIZE_MB || 10) * 1024 * 1024,
  maxVideoSizeBytes: Number(process.env.MAX_VIDEO_SIZE_MB || 50) * 1024 * 1024,
  weatherCacheTtlMs: Number(process.env.WEATHER_CACHE_TTL_MS || 30 * 60 * 1000),
  rainOverrideDefault: String(process.env.RAIN_OVERRIDE || 'false').toLowerCase() === 'true',
  agingCronSchedule: process.env.AGING_CRON_SCHEDULE || '5 0 * * *',
  agingCronEnabled: String(process.env.AGING_CRON_ENABLED || 'true').toLowerCase() === 'true',
};
