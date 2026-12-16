import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import mongoose from 'mongoose';
import { z } from 'zod';
import { env } from '../config/env.js';
import { urgencyConfig } from '../config/urgency.config.js';
import { Notification } from '../models/Notification.js';
import { Report } from '../models/Report.js';
import { StatusHistory } from '../models/StatusHistory.js';
import { analyzeImage, compareRepairImages } from '../services/aiClient.js';
import { findAndMergeCluster } from '../services/cluster.service.js';
import { saveReportImage } from '../services/image.service.js';
import { sseHub } from '../services/sse.service.js';
import { applyLiveUrgencyToReport, computeLivingUrgency } from '../services/urgency.service.js';
import { getRainOverride, getWeatherForLocation } from '../services/weather.service.js';
import { badRequest, notFound } from '../utils/errors.js';
import { computeHotspotCell, parseBbox } from '../utils/geo.js';

const optionalBoolSchema = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .transform((v) => v === true || v === 'true' || v === '1')
  .optional();

export const createReportBodySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  trafficFlow: z.enum(['Low', 'Medium', 'High']),
  source: z.enum(['upload', 'webcam-capture', 'live-stream', 'video']).default('upload'),
  cameraId: z.string().trim().max(80).optional(),
  sessionId: z.string().trim().max(100).optional(),
  area: z.string().trim().min(1).max(100).default('Nagpur'),
  description: z.string().trim().max(500).default(''),
  rainOverride: optionalBoolSchema,
});

export const listReportsQuerySchema = z.object({
  status: z.enum(['Reported', 'Verified', 'Scheduled', 'Fixed']).optional(),
  severity: z.enum(['Low', 'Medium', 'High']).optional(),
  defectType: z
    .enum([
      'Pothole',
      'Longitudinal Crack',
      'Alligator/Transverse Crack',
      'Surface Deterioration',
    ])
    .optional(),
  area: z.string().trim().min(1).optional(),
  bbox: z.string().trim().optional(),
  minUrgency: z.coerce.number().min(0).max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const updateStatusBodySchema = z.object({
  status: z.enum(['Reported', 'Verified', 'Scheduled', 'Fixed']),
  note: z.string().trim().max(300).default(''),
});

function formatReportPayload(reportObj, { merged = false, mergeNotice = null } = {}) {
  return {
    merged,
    mergeNotice,
    report: reportObj,
    urgencyScore: reportObj.urgencyScore ?? reportObj.urgency?.score,
    urgencyBreakdown: reportObj.urgencyBreakdown ?? reportObj.urgency?.breakdown,
    clusterId: reportObj.clusterId,
    reportCount: reportObj.reportCount,
    rainFlag: Boolean(reportObj.urgency?.rainFlag),
    status: reportObj.status,
    imageUrl: reportObj.imageUrl,
    thumbnailUrl: reportObj.thumbnailUrl,
  };
}

async function findReportByIdentifier(id) {
  let doc = await Report.findOne({ reportId: id });
  if (!doc && mongoose.Types.ObjectId.isValid(id)) {
    doc = await Report.findById(id);
  }
  return doc;
}

export async function createReport(req, res, next) {
  try {
    if (!req.file) {
      throw badRequest('Road damage photo is required in field "file"', null, 'MISSING_FILE');
    }

    const body = createReportBodySchema.parse(req.body);
    const now = Date.now();

    // 1. Run AI detection first (if AI service is down, returns 503 cleanly)
    const aiResult = await analyzeImage(
      req.file.buffer,
      req.file.originalname || 'report.jpg',
      req.file.mimetype || 'image/jpeg'
    );

    // 2. Check Open-Meteo rain forecast (with 30-min cache + manual override support)
    const weather = await getWeatherForLocation(body.lat, body.lng, {
      override: body.rainOverride,
    });

    // 3. Persist uploaded photo and thumbnail
    const savedMedia = await saveReportImage(req.file.buffer, req.file.mimetype);

    // 4. Check for open hazard of same defect family within 20 m ($geoNear + atomic increment)
    const clusterResult = await findAndMergeCluster({
      lng: body.lng,
      lat: body.lat,
      defectType: aiResult.defectType,
      rainFlag: weather.rainForecast,
      now,
    });

    if (clusterResult.merged && clusterResult.report) {
      const mergedReport = applyLiveUrgencyToReport(clusterResult.report, {
        rainFlag: weather.rainForecast,
        now,
      });

      if (mergedReport.userId) {
        await Notification.create({
          userId: mergedReport.userId,
          type: 'cluster-merge',
          reportId: mergedReport.reportId,
          message: `Hazard ${mergedReport.reportId} received another report (${mergedReport.reportCount} total reports).`,
        });
      }

      sseHub.emit('cluster-growth', {
        reportId: mergedReport.reportId,
        clusterId: mergedReport.clusterId,
        reportCount: mergedReport.reportCount,
        urgencyScore: mergedReport.urgencyScore,
        message: `Hazard ${mergedReport.reportId} now has ${mergedReport.reportCount} reports`,
      });

      if (mergedReport.urgencyScore >= urgencyConfig.thresholds.highUrgencyAlert) {
        sseHub.emit('high-urgency', {
          reportId: mergedReport.reportId,
          defectType: mergedReport.detection.defectType,
          severity: mergedReport.detection.severity,
          urgencyScore: mergedReport.urgencyScore,
          area: mergedReport.area,
        });
      }

      return res
        .status(200)
        .json(formatReportPayload(mergedReport, { merged: true, mergeNotice: clusterResult.mergeNotice }));
    }

    // 5. Create new hazard report
    const reportId = `RR-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const clusterId = `CL-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const createdAt = new Date(now);
    const urgency = computeLivingUrgency({
      severity: aiResult.severity,
      trafficFlow: body.trafficFlow,
      reportCount: 1,
      createdAt,
      rainFlag: weather.rainForecast,
      now,
    });
    const { cellId } = computeHotspotCell(body.lat, body.lng);

    const createdDoc = await Report.create({
      reportId,
      imageUrl: savedMedia.imageUrl,
      thumbnailUrl: savedMedia.thumbnailUrl,
      source: body.source,
      cameraId: body.cameraId || null,
      sessionId: body.sessionId || null,
      location: {
        type: 'Point',
        coordinates: [body.lng, body.lat],
      },
      area: body.area,
      description: body.description,
      trafficFlow: body.trafficFlow,
      userId: req.user?.id || null,
      status: 'Reported',
      clusterId,
      reportCount: 1,
      detection: {
        detections: aiResult.detections,
        defectType: aiResult.defectType,
        rawDefectType: aiResult.rawDefectType,
        severity: aiResult.severity,
        confidence: aiResult.confidence,
        breakdown: aiResult.breakdown,
        engine: aiResult.engine,
        modelVersion: aiResult.modelVersion,
        inferenceMs: aiResult.inferenceMs,
        frameTimestamp: aiResult.frameTimestamp,
      },
      urgency,
      hotspotCell: cellId,
      createdAt,
      updatedAt: createdAt,
    });

    await StatusHistory.create({
      reportId,
      status: 'Reported',
      changedBy: req.user?.id || null,
      note: 'Initial citizen hazard submission',
      timestamp: createdAt,
    });

    const formatted = applyLiveUrgencyToReport(createdDoc, {
      rainFlag: weather.rainForecast,
      now,
    });

    if (formatted.urgencyScore >= urgencyConfig.thresholds.highUrgencyAlert) {
      sseHub.emit('high-urgency', {
        reportId: formatted.reportId,
        defectType: formatted.detection.defectType,
        severity: formatted.detection.severity,
        urgencyScore: formatted.urgencyScore,
        area: formatted.area,
      });
    }

    return res.status(201).json(formatReportPayload(formatted, { merged: false, mergeNotice: null }));
  } catch (err) {
    return next(err);
  }
}

export async function listReports(req, res, next) {
  try {
    const q = req.validatedQuery || listReportsQuerySchema.parse(req.query);
    const filter = {};

    if (q.status) filter.status = q.status;
    if (q.severity) filter['detection.severity'] = q.severity;
    if (q.defectType) filter['detection.defectType'] = q.defectType;
    if (q.area) filter.area = new RegExp(`^${q.area.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');

    if (q.bbox) {
      const { minLng, minLat, maxLng, maxLat } = parseBbox(q.bbox);
      filter.location = {
        $geoWithin: {
          $box: [
            [minLng, minLat],
            [maxLng, maxLat],
          ],
        },
      };
    }

    const docs = await Report.find(filter).sort({ createdAt: -1 }).lean();
    const now = Date.now();
    const overrideRain = getRainOverride() ? true : undefined;
    let enriched = docs.map((doc) =>
      applyLiveUrgencyToReport(doc, { rainFlag: overrideRain, now })
    );

    if (q.minUrgency !== undefined) {
      enriched = enriched.filter((r) => r.urgencyScore >= q.minUrgency);
    }

    const total = enriched.length;
    const totalPages = Math.max(1, Math.ceil(total / q.limit));
    const start = (q.page - 1) * q.limit;
    const pageItems = enriched.slice(start, start + q.limit);

    return res.json({
      data: pageItems,
      pagination: {
        page: q.page,
        limit: q.limit,
        total,
        totalPages,
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function getReportById(req, res, next) {
  try {
    const doc = await findReportByIdentifier(req.params.id);
    if (!doc) {
      throw notFound(`Report '${req.params.id}' not found`, 'REPORT_NOT_FOUND');
    }

    const overrideRain = getRainOverride() ? true : undefined;
    const liveReport = applyLiveUrgencyToReport(doc, { rainFlag: overrideRain });
    const history = await StatusHistory.find({ reportId: doc.reportId })
      .populate('changedBy', 'name email role')
      .sort({ timestamp: 1 })
      .lean();

    return res.json({
      report: liveReport,
      history,
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateReportStatus(req, res, next) {
  try {
    const { status, note } = req.body;
    const doc = await findReportByIdentifier(req.params.id);
    if (!doc) {
      throw notFound(`Report '${req.params.id}' not found`, 'REPORT_NOT_FOUND');
    }

    const previousStatus = doc.status;
    doc.status = status;
    doc.updatedAt = new Date();
    await doc.save();

    const historyEntry = await StatusHistory.create({
      reportId: doc.reportId,
      status,
      changedBy: req.user.id,
      note: note || `Status updated from ${previousStatus} to ${status}`,
      timestamp: new Date(),
    });

    if (doc.userId) {
      await Notification.create({
        userId: doc.userId,
        type: 'status-change',
        reportId: doc.reportId,
        message: `Your report ${doc.reportId} status changed from ${previousStatus} to ${status}.`,
      });
    }

    sseHub.emit('status-change', {
      reportId: doc.reportId,
      previousStatus,
      status,
      area: doc.area,
    });

    const overrideRain = getRainOverride() ? true : undefined;
    const liveReport = applyLiveUrgencyToReport(doc, { rainFlag: overrideRain });
    return res.json({
      report: liveReport,
      historyEntry,
    });
  } catch (err) {
    return next(err);
  }
}

export const verifyRepairBodySchema = z.object({
  markFixed: optionalBoolSchema,
  notes: z.string().trim().max(300).default(''),
});

export async function verifyRepair(req, res, next) {
  try {
    if (!req.file) {
      throw badRequest('After-repair photo is required in field "file"', null, 'MISSING_FILE');
    }

    const body = verifyRepairBodySchema.parse(req.body || {});
    const doc = await findReportByIdentifier(req.params.id);
    if (!doc) {
      throw notFound(`Report '${req.params.id}' not found`, 'REPORT_NOT_FOUND');
    }

    const relOriginal = doc.imageUrl.replace(/^\/uploads\/?/, '');
    const beforePath = path.resolve(env.uploadDir, relOriginal);
    const beforeBuffer = await fs.readFile(beforePath).catch(() => {
      throw notFound('Original before-repair image file not found on server', 'BEFORE_IMAGE_MISSING');
    });

    const comparison = await compareRepairImages(beforeBuffer, req.file.buffer);
    const afterMedia = await saveReportImage(req.file.buffer, req.file.mimetype);

    doc.repairVerification = {
      verifiedAt: new Date(),
      verifiedBy: req.user.id,
      afterImageUrl: afterMedia.imageUrl,
      afterThumbnailUrl: afterMedia.thumbnailUrl,
      ssimScore: comparison.ssimScore,
      repaired: comparison.repaired,
      notes: body.notes,
    };

    const shouldMarkFixed = comparison.repaired && body.markFixed !== false;
    if (shouldMarkFixed && doc.status !== 'Fixed') {
      const prev = doc.status;
      doc.status = 'Fixed';
      await StatusHistory.create({
        reportId: doc.reportId,
        status: 'Fixed',
        changedBy: req.user.id,
        note: body.notes || `Repair verified via SSIM (${comparison.ssimScore})`,
        timestamp: new Date(),
      });

      if (doc.userId) {
        await Notification.create({
          userId: doc.userId,
          type: 'repair-verified',
          reportId: doc.reportId,
          message: `Repair verified for ${doc.reportId} (SSIM ${comparison.ssimScore}); hazard marked Fixed.`,
        });
      }

      sseHub.emit('status-change', {
        reportId: doc.reportId,
        previousStatus: prev,
        status: 'Fixed',
        area: doc.area,
      });
    }

    doc.updatedAt = new Date();
    await doc.save();

    return res.json({
      report: applyLiveUrgencyToReport(doc),
      verification: comparison,
    });
  } catch (err) {
    return next(err);
  }
}
