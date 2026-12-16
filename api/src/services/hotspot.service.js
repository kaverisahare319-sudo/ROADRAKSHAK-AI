import { urgencyConfig } from '../config/urgency.config.js';
import { Report } from '../models/Report.js';
import { computeHotspotCell } from '../utils/geo.js';

/**
 * Tier 2: Detects recurring road-damage hotspots grouped by ~200 m grid cells.
 */
export async function getRecurringHotspots({ minReports = 2, limit = 20 } = {}) {
  const docs = await Report.find({}).lean();
  const cells = new Map();

  for (const doc of docs) {
    const [lng, lat] = doc.location?.coordinates || [0, 0];
    const grid = doc.hotspotCell
      ? {
          cellId: doc.hotspotCell,
          ...computeHotspotCell(lat, lng, urgencyConfig.hotspot.gridSizeMeters),
        }
      : computeHotspotCell(lat, lng, urgencyConfig.hotspot.gridSizeMeters);

    if (!cells.has(grid.cellId)) {
      cells.set(grid.cellId, {
        cellId: grid.cellId,
        gridSizeMeters: urgencyConfig.hotspot.gridSizeMeters,
        center: { lat: grid.centerLat, lng: grid.centerLng },
        hazardCount: 0,
        totalSubmissions: 0,
        openCount: 0,
        fixedCount: 0,
        maxUrgencyScore: 0,
        defectCounts: {},
        areas: new Set(),
      });
    }

    const entry = cells.get(grid.cellId);
    entry.hazardCount += 1;
    entry.totalSubmissions += doc.reportCount || 1;
    if (doc.status === 'Fixed') {
      entry.fixedCount += 1;
    } else {
      entry.openCount += 1;
    }
    entry.maxUrgencyScore = Math.max(entry.maxUrgencyScore, doc.urgency?.score || 0);
    const defect = doc.detection?.defectType || 'Surface Deterioration';
    entry.defectCounts[defect] = (entry.defectCounts[defect] || 0) + 1;
    if (doc.area) entry.areas.add(doc.area);
  }

  return Array.from(cells.values())
    .filter((c) => c.totalSubmissions >= minReports)
    .map((c) => {
      const dominantDefectType =
        Object.entries(c.defectCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Pothole';
      return {
        cellId: c.cellId,
        gridSizeMeters: c.gridSizeMeters,
        center: c.center,
        areas: Array.from(c.areas),
        hazardCount: c.hazardCount,
        totalSubmissions: c.totalSubmissions,
        openCount: c.openCount,
        fixedCount: c.fixedCount,
        maxUrgencyScore: c.maxUrgencyScore,
        dominantDefectType,
        isRecurringHotspot: c.totalSubmissions >= minReports,
      };
    })
    .sort((a, b) => b.totalSubmissions - a.totalSubmissions || b.maxUrgencyScore - a.maxUrgencyScore)
    .slice(0, limit);
}
