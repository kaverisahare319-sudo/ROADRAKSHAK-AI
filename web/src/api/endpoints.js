import { apiRequest, getApiBaseUrl, IS_MOCK_MODE } from './client.js';
import { MOCK_REPORTS, mockDetectResponse } from './mockData.js';

function toQueryString(params = {}) {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
  });
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

export async function login(email, password) {
  if (IS_MOCK_MODE) {
    const role = email.includes('authority') ? 'authority' : 'citizen';
    return {
      user: { id: 'mock-user', name: role === 'authority' ? 'Mock Authority' : 'Mock Citizen', email, role },
      token: 'mock-jwt-token',
    };
  }
  return apiRequest('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
}

export async function register(name, email, password, role = 'citizen') {
  return apiRequest('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password, role }),
  });
}

export async function fetchMe() {
  if (IS_MOCK_MODE) {
    return { user: { id: 'mock-user', name: 'Mock User', email: 'demo@roadrakshak.in', role: 'authority' } };
  }
  return apiRequest('/api/auth/me');
}

export async function fetchReports(params = {}) {
  if (IS_MOCK_MODE) {
    return { data: MOCK_REPORTS, pagination: { page: 1, limit: 100, total: MOCK_REPORTS.length, totalPages: 1 } };
  }
  return apiRequest(`/api/reports${toQueryString(params)}`);
}

export async function fetchReportDetail(id) {
  if (IS_MOCK_MODE) {
    const found = MOCK_REPORTS.find((r) => r.reportId === id) || MOCK_REPORTS[0];
    return { report: found, history: [{ status: found.status, timestamp: found.createdAt, note: 'Mock seeded report' }] };
  }
  return apiRequest(`/api/reports/${encodeURIComponent(id)}`);
}

export async function createReport(formData) {
  return apiRequest('/api/reports', {
    method: 'POST',
    body: formData,
  });
}

export async function updateReportStatus(id, status, note = '') {
  return apiRequest(`/api/reports/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status, note }),
  });
}

export async function verifyRepair(id, formData) {
  return apiRequest(`/api/reports/${encodeURIComponent(id)}/verify-repair`, {
    method: 'POST',
    body: formData,
  });
}

export async function detectFrame(formData) {
  if (IS_MOCK_MODE) return mockDetectResponse();
  return apiRequest('/api/detect/frame', {
    method: 'POST',
    body: formData,
  });
}

export async function detectVideo(formData, intervalSec = 2) {
  return apiRequest(`/api/detect/video${toQueryString({ intervalSec })}`, {
    method: 'POST',
    body: formData,
  });
}

export async function fetchQueue(params = {}) {
  if (IS_MOCK_MODE) {
    return {
      count: MOCK_REPORTS.length,
      rainOverride: false,
      items: MOCK_REPORTS.map((r, i) => ({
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
  return apiRequest(`/api/queue${toQueryString(params)}`);
}

export async function fetchStats() {
  return apiRequest('/api/stats');
}

export async function fetchHotspots(params = {}) {
  if (IS_MOCK_MODE) return { count: 0, gridSizeMeters: 200, hotspots: [] };
  return apiRequest(`/api/hotspots${toQueryString(params)}`);
}

export async function fetchWeather(lat, lng, override) {
  return apiRequest(`/api/weather${toQueryString({ lat, lng, override })}`);
}

export async function getRainOverride() {
  if (IS_MOCK_MODE) return { rainOverride: false };
  return apiRequest('/api/weather/override');
}

export async function setRainOverride(enabled) {
  if (IS_MOCK_MODE) return { rainOverride: Boolean(enabled) };
  return apiRequest('/api/weather/override', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ enabled: Boolean(enabled) }),
  });
}

export async function fetchNotifications(unreadOnly = false) {
  if (IS_MOCK_MODE) return { unreadCount: 0, data: [] };
  return apiRequest(`/api/notifications${toQueryString({ unreadOnly })}`);
}

export async function markNotificationRead(id) {
  return apiRequest(`/api/notifications/${encodeURIComponent(id)}/read`, {
    method: 'PATCH',
  });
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
