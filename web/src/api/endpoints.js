import { ApiError, apiRequest, getApiBaseUrl, IS_MOCK_MODE } from './client.js';
import {
  buildDemoHotspots,
  buildDemoStats,
  demoHistory,
  demoReports,
  demoState,
  enrichDemoReport,
  mockDetectResponse,
} from './mockData.js';

function toQueryString(params = {}) {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
  });
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

function isLocalDevBackendOffline(err) {
  return (
    import.meta.env.DEV &&
    err instanceof ApiError &&
    (err.status === 0 || err.isEmptyProxyError === true)
  );
}

async function withDevFallback(remoteFn, fallbackFn) {
  if (IS_MOCK_MODE) {
    return fallbackFn();
  }
  try {
    return await remoteFn();
  } catch (err) {
    // Only fall back to local dev sample data when running Vite dev server locally
    // without a reachable backend on :5000. In production builds, real errors surface.
    if (isLocalDevBackendOffline(err)) {
      return fallbackFn();
    }
    throw err;
  }
}

function haversineMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export async function fetchReports(params = {}) {
  return withDevFallback(
    () => apiRequest(`/api/reports${toQueryString(params)}`),
    () => {
      let items = demoReports.map((r) => enrichDemoReport(r));
      if (params.status) items = items.filter((r) => r.status === params.status);
      if (params.severity) items = items.filter((r) => r.detection?.severity === params.severity);
      if (params.defectType) items = items.filter((r) => r.detection?.defectType === params.defectType);
      if (params.area) {
        const q = params.area.toLowerCase();
        items = items.filter((r) => (r.area || '').toLowerCase() === q);
      }
      if (params.minUrgency > 0) {
        items = items.filter((r) => r.urgencyScore >= Number(params.minUrgency));
      }
      const limit = Number(params.limit || 100);
      const sliced = items.slice(0, limit);
      return {
        data: sliced,
        pagination: { page: 1, limit, total: items.length, totalPages: 1 },
      };
    }
  );
}

export async function fetchReportDetail(id) {
  return withDevFallback(
    () => apiRequest(`/api/reports/${encodeURIComponent(id)}`),
    () => {
      const found = demoReports.find((r) => r.reportId === id) || demoReports[0];
      return {
        report: enrichDemoReport(found),
        history: demoHistory.get(found.reportId) || [
          { status: found.status, timestamp: found.createdAt, note: 'Seeded hazard report' },
        ],
      };
    }
  );
}

export async function createReport(formData) {
  return withDevFallback(
    () =>
      apiRequest('/api/reports', {
        method: 'POST',
        body: formData,
      }),
    () => {
      const lat = Number(formData.get('lat'));
      const lng = Number(formData.get('lng'));
      const trafficFlow = formData.get('trafficFlow') || 'Medium';
      const area = String(formData.get('area') || 'Nagpur').trim() || 'Nagpur';
      const description = String(formData.get('description') || '').trim();
      const file = formData.get('file');
      const det = mockDetectResponse();

      const existing = demoReports.find((r) => {
        if (r.status === 'Fixed') return false;
        if (r.detection?.defectType !== det.defectType) return false;
        const [rLng, rLat] = r.location.coordinates;
        return haversineMeters(lat, lng, rLat, rLng) <= 20;
      });

      if (existing) {
        existing.reportCount += 1;
        existing.updatedAt = new Date().toISOString();
        const enriched = enrichDemoReport(existing);
        return {
          merged: true,
          mergeNotice: `Merged with nearby ${existing.reportId} within 20 m`,
          report: enriched,
          urgencyScore: enriched.urgencyScore,
          urgencyBreakdown: enriched.urgencyBreakdown,
          clusterId: enriched.clusterId,
          reportCount: enriched.reportCount,
          rainFlag: Boolean(enriched.urgency?.rainFlag),
          status: enriched.status,
        };
      }

      const idNum = 1011 + demoReports.length;
      const reportId = `RR-NGP-${idNum}`;
      const clusterId = `CL-NGP-${idNum}`;
      const createdAt = new Date().toISOString();
      const imgUrl = file instanceof Blob ? URL.createObjectURL(file) : '';

      const raw = {
        reportId,
        clusterId,
        area,
        status: 'Reported',
        trafficFlow,
        reportCount: 1,
        location: { type: 'Point', coordinates: [lng, lat] },
        imageUrl: imgUrl,
        thumbnailUrl: imgUrl,
        description,
        detection: {
          defectType: det.defectType,
          severity: det.severity,
          confidence: det.confidence,
          engine: det.engine,
          modelVersion: det.modelVersion,
          inferenceMs: det.inferenceMs,
          breakdown: det.breakdown,
          detections: det.detections,
        },
        urgency: { score: 0, rainFlag: demoState.rainOverride },
        createdAt,
        updatedAt: createdAt,
      };
      const enriched = enrichDemoReport(raw);
      demoReports.unshift({
        ...raw,
        urgency: enriched.urgency,
        urgencyScore: enriched.urgencyScore,
        urgencyBreakdown: enriched.urgencyBreakdown,
      });
      demoHistory.set(reportId, [
        { _id: `${reportId}-h1`, status: 'Reported', timestamp: createdAt, note: 'Initial citizen hazard submission' },
      ]);
      return {
        merged: false,
        mergeNotice: null,
        report: enriched,
        urgencyScore: enriched.urgencyScore,
        urgencyBreakdown: enriched.urgencyBreakdown,
        clusterId,
        reportCount: 1,
        rainFlag: Boolean(enriched.urgency?.rainFlag),
        status: 'Reported',
      };
    }
  );
}

export async function updateReportStatus(id, status, note = '') {
  return withDevFallback(
    () =>
      apiRequest(`/api/reports/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, note }),
      }),
    () => {
      const target = demoReports.find((r) => r.reportId === id);
      if (!target) {
        throw new ApiError(404, 'REPORT_NOT_FOUND', `Report '${id}' not found`);
      }
      const prev = target.status;
      target.status = status;
      target.updatedAt = new Date().toISOString();
      const entry = {
        _id: `${id}-h-${Date.now()}`,
        status,
        timestamp: target.updatedAt,
        note: note || `Status updated from ${prev} to ${status}`,
      };
      const hist = demoHistory.get(id) || [];
      hist.push(entry);
      demoHistory.set(id, hist);
      return { report: enrichDemoReport(target), historyEntry: entry };
    }
  );
}

export async function verifyRepair(id, formData) {
  return withDevFallback(
    () =>
      apiRequest(`/api/reports/${encodeURIComponent(id)}/verify-repair`, {
        method: 'POST',
        body: formData,
      }),
    () => {
      const target = demoReports.find((r) => r.reportId === id);
      if (!target) {
        throw new ApiError(404, 'REPORT_NOT_FOUND', `Report '${id}' not found`);
      }
      const markFixed = String(formData.get('markFixed')) !== 'false';
      const notes = String(formData.get('notes') || '').trim();
      const verification = {
        ssimScore: 0.31,
        surfaceChanged: true,
        repaired: true,
        engine: 'simulated',
      };
      target.repairVerification = {
        verifiedAt: new Date().toISOString(),
        ssimScore: verification.ssimScore,
        repaired: true,
        notes,
      };
      if (markFixed && target.status !== 'Fixed') {
        target.status = 'Fixed';
        target.updatedAt = new Date().toISOString();
        const hist = demoHistory.get(id) || [];
        hist.push({
          _id: `${id}-h-${Date.now()}`,
          status: 'Fixed',
          timestamp: target.updatedAt,
          note: notes || `Repair verified via SSIM (${verification.ssimScore})`,
        });
        demoHistory.set(id, hist);
      }
      return { report: enrichDemoReport(target), verification };
    }
  );
}

export async function detectFrame(formData) {
  return withDevFallback(
    () =>
      apiRequest('/api/detect/frame', {
        method: 'POST',
        body: formData,
      }),
    () => mockDetectResponse()
  );
}

export async function detectVideo(formData, intervalSec = 2) {
  return withDevFallback(
    () =>
      apiRequest(`/api/detect/video${toQueryString({ intervalSec })}`, {
        method: 'POST',
        body: formData,
      }),
    () => ({
      ...mockDetectResponse(),
      framesAnalyzed: 5,
      intervalSec,
    })
  );
}

export async function fetchQueue(params = {}) {
  return withDevFallback(
    () => apiRequest(`/api/queue${toQueryString(params)}`),
    () => {
      const overrideRain =
        typeof params.rainOverride === 'boolean' ? params.rainOverride : demoState.rainOverride;
      let open = demoReports
        .filter((r) => r.status !== 'Fixed')
        .map((r) => enrichDemoReport(r, overrideRain));

      if (params.area) {
        const q = params.area.toLowerCase();
        open = open.filter((r) => (r.area || '').toLowerCase().includes(q));
      }
      if (params.defectType) {
        open = open.filter((r) => r.detection?.defectType === params.defectType);
      }

      open.sort((a, b) => {
        if (b.urgencyScore !== a.urgencyScore) return b.urgencyScore - a.urgencyScore;
        return (b.reportCount || 1) - (a.reportCount || 1);
      });

      const limit = Number(params.limit || 20);
      const sliced = open.slice(0, limit);

      return {
        count: sliced.length,
        rainOverride: Boolean(overrideRain),
        items: sliced.map((r, i) => ({
          rank: i + 1,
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
      };
    }
  );
}

export async function fetchStats() {
  return withDevFallback(
    () => apiRequest('/api/stats'),
    () => buildDemoStats()
  );
}

export async function fetchHotspots(params = {}) {
  return withDevFallback(
    () => apiRequest(`/api/hotspots${toQueryString(params)}`),
    () =>
      buildDemoHotspots({
        minReports: Number(params.minReports || 2),
        limit: Number(params.limit || 20),
      })
  );
}

export async function fetchWeather(lat, lng, override) {
  return withDevFallback(
    () => apiRequest(`/api/weather${toQueryString({ lat, lng, override })}`),
    () => ({
      lat,
      lng,
      rainForecast: typeof override === 'boolean' ? override : demoState.rainOverride,
      manualOverride: demoState.rainOverride,
      source: 'offline-demo',
    })
  );
}

export async function getRainOverride() {
  return withDevFallback(
    () => apiRequest('/api/weather/override'),
    () => ({ rainOverride: demoState.rainOverride })
  );
}

export async function setRainOverride(enabled) {
  return withDevFallback(
    () =>
      apiRequest('/api/weather/override', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: Boolean(enabled) }),
      }),
    () => {
      demoState.rainOverride = Boolean(enabled);
      return { rainOverride: demoState.rainOverride };
    }
  );
}

export async function fetchHealth() {
  return apiRequest('/api/health');
}

export function openEventStream({ onConnected, onEvent, onError }) {
  if (IS_MOCK_MODE) {
    onConnected?.({ message: 'Mock SSE' });
    return () => {};
  }
  const base = getApiBaseUrl();
  const es = new EventSource(`${base}/api/stream`);
  es.addEventListener('connected', (e) => {
    try {
      onConnected?.(JSON.parse(e.data));
    } catch {
      onConnected?.({});
    }
  });

  ['high-urgency', 'cluster-growth', 'aging-escalation', 'status-change'].forEach((evt) => {
    es.addEventListener(evt, (e) => {
      try {
        onEvent?.(evt, JSON.parse(e.data));
      } catch {
        onEvent?.(evt, {});
      }
    });
  });

  es.onerror = (err) => {
    onError?.(err);
  };

  return () => es.close();
}
