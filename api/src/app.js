import path from 'path';
import { fileURLToPath } from 'url';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { apiRateLimiter } from './middleware/rateLimit.js';
import { MediaAsset } from './models/MediaAsset.js';
import apiRoutes from './routes/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BUNDLED_UPLOADS_DIR = path.resolve(__dirname, '..', 'uploads');

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  const allowedOrigins =
    env.corsOrigin === '*'
      ? true
      : env.corsOrigin
          .split(',')
          .map((s) => s.trim().replace(/\/+$/, ''))
          .filter(Boolean);
  app.use(
    cors({
      origin: allowedOrigins,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  if (env.nodeEnv !== 'test') {
    app.use(
      pinoHttp({
        logger,
        autoLogging: {
          ignore: (req) => req.url === '/api/health' || req.url === '/api/stream',
        },
      })
    );
  }

  const staticUploadOpts = {
    etag: true,
    maxAge: 0,
    setHeaders: (res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    },
  };

  app.use('/uploads', express.static(path.resolve(env.uploadDir), staticUploadOpts));
  if (path.resolve(env.uploadDir) !== BUNDLED_UPLOADS_DIR) {
    app.use('/uploads', express.static(BUNDLED_UPLOADS_DIR, staticUploadOpts));
  }
  app.get('/uploads/*', async (req, res, next) => {
    try {
      const key = String(req.params[0] || '').replace(/^\/+/, '');
      if (!key) return next();
      const asset = await MediaAsset.findOne({ key }).lean();
      if (!asset?.data) return next();
      const buf = Buffer.isBuffer(asset.data) ? asset.data : Buffer.from(asset.data.buffer || asset.data);
      res.setHeader('Content-Type', asset.contentType || 'image/jpeg');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      return res.send(buf);
    } catch (err) {
      return next(err);
    }
  });

  app.use('/api', apiRateLimiter, apiRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
