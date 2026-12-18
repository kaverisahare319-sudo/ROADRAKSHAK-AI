import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { urgencyConfig } from '../config/urgency.config.js';
import { serviceUnavailable } from '../utils/errors.js';

const DEFECT_FAMILY_MAP = {
  Pothole: 'Pothole',
  'Longitudinal Crack': 'Longitudinal Crack',
  'Alligator Crack': 'Alligator/Transverse Crack',
  'Transverse Crack': 'Alligator/Transverse Crack',
  'Surface Deterioration': 'Surface Deterioration',
};

export function mapDefectType(aiClass) {
  return DEFECT_FAMILY_MAP[aiClass] || 'Surface Deterioration';
}

export function mergeBreakdownToFourClasses(aiBreakdown = {}) {
  const merged = {
    Pothole: Number(aiBreakdown.Pothole || 0),
    'Longitudinal Crack': Number(aiBreakdown['Longitudinal Crack'] || 0),
    'Alligator/Transverse Crack':
      Number(aiBreakdown['Alligator Crack'] || 0) +
      Number(aiBreakdown['Transverse Crack'] || 0),
    'Surface Deterioration': Number(aiBreakdown['Surface Deterioration'] || 0),
  };

  for (const key of Object.keys(merged)) {
    merged[key] = Number(merged[key].toFixed(4));
  }
  return merged;
}

export function normalizeAiResult(raw) {
  const mappedDetections = (raw.detections || []).map((d) => ({
    ...d,
    rawClass: d.class,
    class: mapDefectType(d.class),
  }));

  return {
    detections: mappedDetections,
    defectType: mapDefectType(raw.defectType),
    rawDefectType: raw.defectType,
    severity: urgencyConfig.severityWeights[raw.severity] ? raw.severity : 'Low',
    breakdown: mergeBreakdownToFourClasses(raw.breakdown),
    confidence: Number(raw.confidence || 0),
    engine: raw.engine,
    modelVersion: raw.modelVersion,
    inferenceMs: Number(raw.inferenceMs || 0),
    frameTimestamp: raw.frameTimestamp ?? null,
  };
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function callAiWithRetry(path, buildOptions) {
  const primaryUrl = `${env.aiServiceUrl}${path}`;
  const fallbackUrl = primaryUrl.startsWith('http://localhost:')
    ? primaryUrl.replace('http://localhost:', 'http://127.0.0.1:')
    : primaryUrl;
  const attemptsConfig = [
    { url: primaryUrl, timeout: env.aiTimeoutMs },
    { url: fallbackUrl, timeout: env.aiRetryTimeoutMs },
  ];
  let lastError = null;

  for (let attempt = 0; attempt < attemptsConfig.length; attempt += 1) {
    const { url, timeout } = attemptsConfig[attempt];
    try {
      const response = await fetchWithTimeout(url, buildOptions(), timeout);
      if (!response.ok) {
        const text = await response.text().catch(() => '');
        // 4xx from AI means bad client media; do not retry
        if (response.status >= 400 && response.status < 500) {
          throw serviceUnavailable(
            `AI service rejected media (${response.status}): ${text}`,
            { status: response.status },
            'AI_INVALID_MEDIA'
          );
        }
        throw new Error(`AI service HTTP ${response.status}: ${text}`);
      }
      return await response.json();
    } catch (err) {
      if (err?.code === 'AI_INVALID_MEDIA') throw err;
      lastError = err;
      logger.warn(
        {
          attempt: attempt + 1,
          url,
          err: err.message,
          cause: err.cause?.code || err.cause?.message || null,
        },
        'AI service request failed'
      );
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 50));
      }
    }
  }

  throw serviceUnavailable(
    'AI detection service is temporarily unavailable. Please retry shortly.',
    { reason: lastError?.cause?.code || lastError?.message || 'timeout' },
    'AI_SERVICE_UNAVAILABLE'
  );
}

export async function analyzeImage(buffer, filename = 'frame.jpg', mimetype = 'image/jpeg', frameTimestamp = null) {
  if (!env.aiServiceUrl) {
    throw serviceUnavailable(
      'AI detection service URL (AI_SERVICE_URL) is not configured.',
      { reason: 'MISSING_AI_SERVICE_URL' },
      'AI_SERVICE_UNAVAILABLE'
    );
  }
  const raw = await callAiWithRetry('/analyze', () => {
    const form = new FormData();
    form.append('file', new Blob([buffer], { type: mimetype }), filename);
    if (frameTimestamp !== null && frameTimestamp !== undefined) {
      form.append('frameTimestamp', String(frameTimestamp));
    }
    return { method: 'POST', body: form };
  });

  return normalizeAiResult(raw);
}

export async function analyzeVideo(buffer, filename = 'clip.mp4', mimetype = 'video/mp4', intervalSec = 2.0) {
  if (!env.aiServiceUrl) {
    throw serviceUnavailable(
      'AI detection service URL (AI_SERVICE_URL) is not configured.',
      { reason: 'MISSING_AI_SERVICE_URL' },
      'AI_SERVICE_UNAVAILABLE'
    );
  }
  const raw = await callAiWithRetry(`/analyze-video?interval_sec=${encodeURIComponent(intervalSec)}`, () => {
    const form = new FormData();
    form.append('file', new Blob([buffer], { type: mimetype }), filename);
    return { method: 'POST', body: form };
  });

  return {
    ...raw,
    defectType: mapDefectType(raw.defectType),
    breakdown: mergeBreakdownToFourClasses(raw.breakdown),
    detections: (raw.detections || []).map((d) => ({ ...d, class: mapDefectType(d.class) })),
    frames: (raw.frames || []).map((f) => ({
      ...f,
      defectType: mapDefectType(f.defectType),
      breakdown: mergeBreakdownToFourClasses(f.breakdown),
      detections: (f.detections || []).map((d) => ({ ...d, class: mapDefectType(d.class) })),
    })),
  };
}

export async function compareRepairImages(beforeBuffer, afterBuffer) {
  if (!env.aiServiceUrl) {
    throw serviceUnavailable(
      'AI detection service URL (AI_SERVICE_URL) is not configured.',
      { reason: 'MISSING_AI_SERVICE_URL' },
      'AI_SERVICE_UNAVAILABLE'
    );
  }
  return callAiWithRetry('/compare-repair', () => {
    const form = new FormData();
    form.append('before_file', new Blob([beforeBuffer], { type: 'image/jpeg' }), 'before.jpg');
    form.append('after_file', new Blob([afterBuffer], { type: 'image/jpeg' }), 'after.jpg');
    return { method: 'POST', body: form };
  });
}

export async function getAiHealth() {
  if (!env.aiServiceUrl) {
    return { reachable: false, configured: false, error: 'AI_SERVICE_URL is not configured' };
  }
  try {
    const res = await fetchWithTimeout(`${env.aiServiceUrl}/health`, { method: 'GET' }, 2500);
    if (!res.ok) return { reachable: false, status: res.status };
    const body = await res.json();
    return { reachable: true, ...body };
  } catch (err) {
    return { reachable: false, error: err.message };
  }
}
