import crypto from 'crypto';
import { z } from 'zod';
import { CameraSession } from '../models/CameraSession.js';
import { analyzeImage, analyzeVideo } from '../services/aiClient.js';
import { badRequest } from '../utils/errors.js';

export const frameBodySchema = z.object({
  cameraId: z.string().trim().min(1).max(80).default('cam-default'),
  sessionId: z.string().trim().min(1).max(100).optional(),
  frameTimestamp: z.coerce.number().finite().nonnegative().optional(),
});

export const videoQuerySchema = z.object({
  intervalSec: z.coerce.number().min(0.5).max(30).default(2.0),
});

export async function detectFrame(req, res, next) {
  try {
    if (!req.file) {
      throw badRequest('Image frame file is required in field "file"', null, 'MISSING_FILE');
    }

    const parsed = frameBodySchema.parse(req.body || {});
    const sessionId = parsed.sessionId || `sess-${crypto.randomUUID()}`;
    const frameTs = parsed.frameTimestamp ?? Date.now();

    let session = await CameraSession.findOne({ sessionId });
    if (!session) {
      session = await CameraSession.create({
        sessionId,
        cameraId: parsed.cameraId,
        userId: req.user?.id || null,
        startedAt: new Date(),
        lastFrameTimestamp: 0,
      });
    }

    // Drop stale / out-of-order frames for live camera streams (1-2 fps)
    if (
      parsed.frameTimestamp !== undefined &&
      session.lastFrameTimestamp > 0 &&
      frameTs <= session.lastFrameTimestamp
    ) {
      await CameraSession.updateOne(
        { _id: session._id },
        { $inc: { framesDropped: 1 } }
      );
      return res.json({
        dropped: true,
        reason: 'stale_frame',
        sessionId,
        cameraId: parsed.cameraId,
        frameTimestamp: frameTs,
        lastFrameTimestamp: session.lastFrameTimestamp,
        detections: [],
      });
    }

    const result = await analyzeImage(
      req.file.buffer,
      req.file.originalname || 'frame.jpg',
      req.file.mimetype || 'image/jpeg',
      frameTs
    );

    const updatedSession = await CameraSession.findOneAndUpdate(
      { _id: session._id },
      {
        $inc: {
          framesProcessed: 1,
          detectionsCount: result.detections.length,
        },
        $max: { lastFrameTimestamp: frameTs },
      },
      { new: true }
    );

    return res.json({
      dropped: false,
      sessionId,
      cameraId: parsed.cameraId,
      sessionStats: {
        framesProcessed: updatedSession.framesProcessed,
        framesDropped: updatedSession.framesDropped,
        detectionsCount: updatedSession.detectionsCount,
      },
      detections: result.detections.map((d) => ({
        class: d.class,
        bbox: d.bbox,
        confidence: d.confidence,
        severity: d.severity,
      })),
      defectType: result.defectType,
      severity: result.severity,
      breakdown: result.breakdown,
      confidence: result.confidence,
      engine: result.engine,
      modelVersion: result.modelVersion,
      inferenceMs: result.inferenceMs,
      frameTimestamp: result.frameTimestamp,
    });
  } catch (err) {
    return next(err);
  }
}

export async function detectVideo(req, res, next) {
  try {
    if (!req.file) {
      throw badRequest('Video file is required in field "file"', null, 'MISSING_FILE');
    }

    const { intervalSec } = videoQuerySchema.parse({
      intervalSec: req.query.intervalSec ?? req.body?.intervalSec,
    });

    const result = await analyzeVideo(
      req.file.buffer,
      req.file.originalname || 'clip.mp4',
      req.file.mimetype || 'video/mp4',
      intervalSec
    );

    return res.json(result);
  } catch (err) {
    return next(err);
  }
}
