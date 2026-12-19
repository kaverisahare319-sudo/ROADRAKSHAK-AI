import { createApp } from './src/app.js';
import { connectDB } from './src/config/db.js';
import { logger } from './src/config/logger.js';

const app = createApp();

export { app };

/**
 * Vercel Serverless Function entry point.
 * Reuses the Express app and cached Mongoose connection across warm invocations
 * without calling app.listen() or starting node-cron timers.
 */
export default async function handler(req, res) {
  const pathname = (req.url || '/').split('?')[0];
  const isHealthCheck = pathname === '/api/health';
  const isStreamRoute = pathname === '/api/stream';
  const isApiRoute = pathname === '/api' || pathname.startsWith('/api/');
  const isUploadRoute = pathname.startsWith('/uploads/');

  if ((isApiRoute && !isStreamRoute) || isUploadRoute) {
    try {
      await connectDB();
    } catch (err) {
      logger.error({ err: err.message, path: pathname }, 'MongoDB connection failed in serverless handler');
      if (isApiRoute && !isHealthCheck) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(
          JSON.stringify({
            error: {
              code: 'DATABASE_CONNECTION_ERROR',
              message: 'Failed to connect to MongoDB',
              details: null,
            },
          })
        );
        return undefined;
      }
    }
  }

  return app(req, res);
}
