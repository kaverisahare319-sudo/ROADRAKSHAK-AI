import { z } from 'zod';
import { urgencyConfig } from '../config/urgency.config.js';
import { Report } from '../models/Report.js';
import { getRecurringHotspots } from '../services/hotspot.service.js';
import { applyLiveUrgencyToReport } from '../services/urgency.service.js';
import { getRainOverride } from '../services/weather.service.js';

const optionalBoolSchema = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .transform((v) => v === true || v === 'true' || v === '1')
  .optional();

export const queueQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  area: z.string().trim().min(1).optional(),
  defectType: z
    .enum([
      'Pothole',
      'Longitudinal Crack',
      'Alligator/Transverse Crack',
      'Surface Deterioration',
    ])
    .optional(),
  rainOverride: optionalBoolSchema,
});

export async function getPriorityQueue(req, res, next) {
  try {
    const q = req.validatedQuery || queueQuerySchema.parse(req.query);
    const filter = { status: { $ne: 'Fixed' } };

    if (q.area) {
      filter.area = new RegExp(`^${q.area.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
    }
    if (q.defectType) {
      filter['detection.defectType'] = q.defectType;
    }

    const openDocs = await Report.find(filter).lean();
    const now = Date.now();
    const overrideRain =
      typeof q.rainOverride === 'boolean'
        ? q.rainOverride
        : getRainOverride()
        ? true
        : undefined;

    const ranked = openDocs
      .map((doc) =>
        applyLiveUrgencyToReport(doc, {
          rainFlag: overrideRain,
          now,
        })
      )
      .sort((a, b) => {
        if (b.urgencyScore !== a.urgencyScore) return b.urgencyScore - a.urgencyScore;
        if (b.reportCount !== a.reportCount) return b.reportCount - a.reportCount;
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      })
      .slice(0, q.limit);

    return res.json({
      count: ranked.length,
      rainOverride: typeof overrideRain === 'boolean' ? overrideRain : false,
      items: ranked.map((r, idx) => ({
        rank: idx + 1,
        reportId: r.reportId,
        clusterId: r.clusterId,
        defectType: r.detection.defectType,
        severity: r.detection.severity,
        confidence: r.detection.confidence,
        trafficFlow: r.trafficFlow,
        status: r.status,
        area: r.area,
        location: r.location,
        reportCount: r.reportCount,
        urgencyScore: r.urgencyScore,
        urgencyBreakdown: r.urgencyBreakdown,
        rainFlag: r.urgency.rainFlag,
        imageUrl: r.imageUrl,
        thumbnailUrl: r.thumbnailUrl,
        createdAt: r.createdAt,
      })),
    });
  } catch (err) {
    return next(err);
  }
}

export async function getDashboardStats(_req, res, next) {
  try {
    const docs = await Report.find({}).lean();
    const now = Date.now();

    const damageDistribution = Object.fromEntries(
      urgencyConfig.defectTypes.map((t) => [t, 0])
    );
    const statusCounts = Object.fromEntries(
      urgencyConfig.statuses.map((s) => [s, 0])
    );
    const severityDistribution = { Low: 0, Medium: 0, High: 0 };
    const areaMap = new Map();

    let openReports = 0;
    let fixedReports = 0;
    let highPriorityCount = 0;
    let totalComplaintSubmissions = 0;

    for (const doc of docs) {
      const enriched = applyLiveUrgencyToReport(doc, { now });
      const defect = enriched.detection?.defectType;
      const sev = enriched.detection?.severity;
      const status = enriched.status;
      const area = enriched.area || 'Unknown';

      totalComplaintSubmissions += enriched.reportCount || 1;

      if (defect && damageDistribution[defect] !== undefined) {
        damageDistribution[defect] += 1;
      }
      if (sev && severityDistribution[sev] !== undefined) {
        severityDistribution[sev] += 1;
      }
      if (status && statusCounts[status] !== undefined) {
        statusCounts[status] += 1;
      }

      const isFixed = status === 'Fixed';
      if (isFixed) {
        fixedReports += 1;
      } else {
        openReports += 1;
        if (enriched.urgencyScore >= urgencyConfig.thresholds.highUrgencyAlert) {
          highPriorityCount += 1;
        }
      }

      if (!areaMap.has(area)) {
        areaMap.set(area, { area, count: 0, openCount: 0, totalUrgency: 0 });
      }
      const areaEntry = areaMap.get(area);
      areaEntry.count += 1;
      if (!isFixed) {
        areaEntry.openCount += 1;
        areaEntry.totalUrgency += enriched.urgencyScore;
      }
    }

    const reportsPerArea = Array.from(areaMap.values())
      .map((a) => ({
        area: a.area,
        count: a.count,
        openCount: a.openCount,
        avgOpenUrgency: a.openCount > 0 ? Math.round(a.totalUrgency / a.openCount) : 0,
      }))
      .sort((a, b) => b.count - a.count);

    return res.json({
      totalReports: docs.length,
      openReports,
      fixedReports,
      totalComplaintSubmissions,
      highPriorityCount,
      damageDistribution,
      severityDistribution,
      statusCounts,
      reportsPerArea,
    });
  } catch (err) {
    return next(err);
  }
}

export const hotspotsQuerySchema = z.object({
  minReports: z.coerce.number().int().min(1).max(50).default(2),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export async function listHotspots(req, res, next) {
  try {
    const q = req.validatedQuery || hotspotsQuerySchema.parse(req.query);
    const hotspots = await getRecurringHotspots({
      minReports: q.minReports,
      limit: q.limit,
    });
    return res.json({
      count: hotspots.length,
      gridSizeMeters: urgencyConfig.hotspot.gridSizeMeters,
      hotspots,
    });
  } catch (err) {
    return next(err);
  }
}
