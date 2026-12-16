import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { urgencyConfig } from '../config/urgency.config.js';

const weatherCache = new Map();
let globalManualRainOverride = env.rainOverrideDefault;

function cacheKey(lat, lng) {
  return `${Number(lat).toFixed(2)},${Number(lng).toFixed(2)}`;
}

export function setRainOverride(enabled) {
  globalManualRainOverride = Boolean(enabled);
  return globalManualRainOverride;
}

export function getRainOverride() {
  return globalManualRainOverride;
}

export function clearWeatherCache() {
  weatherCache.clear();
}

/**
 * Fetches rain forecast from Open-Meteo (no API key required) with a 30-minute
 * per-location cache and optional manual override flag for demos.
 */
export async function getWeatherForLocation(lat, lng, { override } = {}) {
  const manualFlag =
    typeof override === 'boolean' ? override : globalManualRainOverride;

  if (manualFlag) {
    return {
      lat,
      lng,
      rainForecast: true,
      manualOverride: true,
      source: 'manual-override',
      precipitationMm24h: null,
      maxRainProbabilityPct: 100,
      cached: false,
      fetchedAt: new Date().toISOString(),
    };
  }

  const key = cacheKey(lat, lng);
  const now = Date.now();
  const cached = weatherCache.get(key);
  if (cached && now - cached.storedAt < env.weatherCacheTtlMs) {
    return { ...cached.data, cached: true };
  }

  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}` +
    `&longitude=${encodeURIComponent(lng)}&hourly=precipitation_probability,precipitation&forecast_days=1`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (!response.ok) {
      throw new Error(`Open-Meteo returned HTTP ${response.status}`);
    }

    const json = await response.json();
    const probs = json?.hourly?.precipitation_probability || [];
    const precips = json?.hourly?.precipitation || [];

    const maxProb = probs.length ? Math.max(...probs.slice(0, 24).map(Number)) : 0;
    const totalPrecip = precips.length
      ? Number(precips.slice(0, 24).reduce((acc, v) => acc + Number(v || 0), 0).toFixed(2))
      : 0;

    const rainForecast =
      totalPrecip >= urgencyConfig.weather.precipitationMmThreshold ||
      maxProb >= urgencyConfig.weather.probabilityPctThreshold;

    const data = {
      lat,
      lng,
      rainForecast,
      manualOverride: false,
      source: 'open-meteo',
      precipitationMm24h: totalPrecip,
      maxRainProbabilityPct: maxProb,
      cached: false,
      fetchedAt: new Date(now).toISOString(),
    };

    weatherCache.set(key, { storedAt: now, data });
    return data;
  } catch (err) {
    logger.warn({ err: err.message, lat, lng }, 'Open-Meteo lookup failed; defaulting to no rain');
    return {
      lat,
      lng,
      rainForecast: false,
      manualOverride: false,
      source: 'fallback-offline',
      precipitationMm24h: 0,
      maxRainProbabilityPct: 0,
      cached: false,
      fetchedAt: new Date(now).toISOString(),
    };
  }
}
