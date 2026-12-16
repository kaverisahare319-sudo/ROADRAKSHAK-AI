import rateLimit from 'express-rate-limit';

function rateLimitHandler(_req, res) {
  res.status(429).json({
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Too many requests, please slow down and retry shortly.',
      details: null,
    },
  });
}

export const apiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  // Live camera /detect/* frames, SSE /stream, and /health must not starve normal API routes
  skip: (req) =>
    req.path.startsWith('/detect') || req.path === '/stream' || req.path === '/health',
  handler: rateLimitHandler,
});

// Dedicated rate limiter for AI-intensive /api/detect/* endpoints (supports 1-2 fps live streams)
export const detectRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 240,
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler,
});
