import { urgencyConfig } from '../config/urgency.config.js';
import { badRequest } from './errors.js';

const EARTH_RADIUS_M = 6371000;

export function toRad(deg) {
  return (deg * Math.PI) / 180;
}

export function haversineMeters(lat1, lng1, lat2, lng2) {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(a)));
}

/**
 * Parses a comma-separated bounding box: "minLng,minLat,maxLng,maxLat".
 */
export function parseBbox(bboxStr) {
  const parts = String(bboxStr)
    .split(',')
    .map((v) => Number(v.trim()));
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
    throw badRequest('bbox must be "minLng,minLat,maxLng,maxLat"', { bbox: bboxStr }, 'INVALID_BBOX');
  }
  const [minLng, minLat, maxLng, maxLat] = parts;
  if (
    minLng < -180 ||
    maxLng > 180 ||
    minLat < -90 ||
    maxLat > 90 ||
    minLng >= maxLng ||
    minLat >= maxLat
  ) {
    throw badRequest('Invalid bbox coordinate bounds', { bbox: bboxStr }, 'INVALID_BBOX');
  }
  return { minLng, minLat, maxLng, maxLat };
}

/**
 * Maps lat/lng to a deterministic ~200m square grid cell identifier for
 * Tier 2 recurring hotspot detection.
 */
export function computeHotspotCell(lat, lng, gridMeters = urgencyConfig.hotspot.gridSizeMeters) {
  // ~111,320 meters per degree of latitude
  const latStep = gridMeters / 111320;
  const cosLat = Math.max(0.1, Math.cos(toRad(lat)));
  const lngStep = gridMeters / (111320 * cosLat);

  const latIdx = Math.floor(lat / latStep);
  const lngIdx = Math.floor(lng / lngStep);

  return {
    cellId: `GRID_${gridMeters}M_${latIdx}_${lngIdx}`,
    centerLat: Number(((latIdx + 0.5) * latStep).toFixed(6)),
    centerLng: Number(((lngIdx + 0.5) * lngStep).toFixed(6)),
  };
}
