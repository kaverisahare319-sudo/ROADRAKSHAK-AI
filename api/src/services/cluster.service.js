import { urgencyConfig } from '../config/urgency.config.js';
import { Report } from '../models/Report.js';
import { computeLivingUrgency } from './urgency.service.js';

/**
 * Finds an open hazard within 20 m of the same defect family via MongoDB $geoNear
 * and atomically increments its reportCount using findOneAndUpdate.
 * Recomputes and stores the updated Living Urgency Score.
 */
export async function findAndMergeCluster({
  lng,
  lat,
  defectType,
  rainFlag = false,
  now = Date.now(),
  ReportModel = Report,
  radiusMeters = urgencyConfig.cluster.radiusMeters,
}) {
  const candidates = await ReportModel.aggregate([
    {
      $geoNear: {
        near: { type: 'Point', coordinates: [lng, lat] },
        distanceField: 'distanceMeters',
        maxDistance: radiusMeters,
        spherical: true,
        query: {
          status: { $ne: 'Fixed' },
          'detection.defectType': defectType,
        },
      },
    },
    { $limit: 1 },
  ]);

  if (!candidates || candidates.length === 0) {
    return { merged: false, report: null, distanceMeters: null, mergeNotice: null };
  }

  const target = candidates[0];

  // Atomic increment guards against concurrent duplicate creation on the same hazard
  const incremented = await ReportModel.findOneAndUpdate(
    { _id: target._id, status: { $ne: 'Fixed' } },
    {
      $inc: { reportCount: 1 },
      $set: { updatedAt: new Date(now) },
    },
    { new: true }
  );

  if (!incremented) {
    return { merged: false, report: null, distanceMeters: null, mergeNotice: null };
  }

  const nextUrgency = computeLivingUrgency({
    severity: incremented.detection.severity,
    trafficFlow: incremented.trafficFlow,
    reportCount: incremented.reportCount,
    createdAt: incremented.createdAt,
    rainFlag,
    now,
  });

  const updated = await ReportModel.findByIdAndUpdate(
    incremented._id,
    { $set: { urgency: nextUrgency, updatedAt: new Date(now) } },
    { new: true }
  );

  const distanceMeters = Math.round((target.distanceMeters || 0) * 10) / 10;
  const mergeNotice = `Merged into existing hazard ${updated.reportId} (${distanceMeters} m away, ${updated.reportCount} total reports)`;

  return {
    merged: true,
    report: updated,
    distanceMeters,
    mergeNotice,
  };
}
