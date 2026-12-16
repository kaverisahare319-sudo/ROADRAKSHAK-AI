const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
export const IS_MOCK_MODE = String(import.meta.env.VITE_USE_MOCK || 'false').toLowerCase() === 'true';

const TOKEN_KEY = 'roadrakshak_jwt';

export function getApiBaseUrl() {
  return BASE;
}

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export function getMediaUrl(path) {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
    return path;
  }
  return `${BASE}${path.startsWith('/') ? path : `/${path}`}`;
}

export class ApiError extends Error {
  constructor(status, code, message, details = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function mapFriendlyError(status, code, serverMessage, details) {
  if (status === 429 || code === 'RATE_LIMIT_EXCEEDED') {
    return (
      serverMessage ||
      'Rate limit reached (429). Please wait a few seconds before sending more frames.'
    );
  }
  if (status === 503 || code === 'AI_SERVICE_UNAVAILABLE') {
    return (
      serverMessage ||
      'AI detection service is temporarily unavailable (503). Please retry in a moment.'
    );
  }
  if (status === 413 || code === 'FILE_TOO_LARGE') {
    return serverMessage || 'Uploaded file exceeds the allowed size limit (10 MB for images, 50 MB for video).';
  }
  if (status === 401 || code === 'UNAUTHORIZED') {
    return serverMessage || 'Your session has expired or requires sign-in. Please log in again.';
  }
  if (status === 400 && (code === 'VALIDATION_ERROR' || code === 'INVALID_FILE_TYPE')) {
    if (Array.isArray(details) && details.length > 0) {
      const first = details[0];
      return `${serverMessage}: ${first.path ? `${first.path} — ` : ''}${first.message}`;
    }
    return serverMessage || 'Invalid request input.';
  }
  if (status >= 500 && !serverMessage) {
    return `Backend API server error (${status}). Ensure the API server (port 5000) and MongoDB are running.`;
  }
  return serverMessage || `Request failed (${status})`;
}

export async function apiRequest(path, options = {}) {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      'Cannot connect to the RoadRakshak API server. Check that the backend is running.'
    );
  }

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json().catch(() => null) : null;

  if (!res.ok) {
    const errObj = data?.error || {};
    const code = errObj.code || (res.status === 413 ? 'FILE_TOO_LARGE' : 'API_ERROR');
    const message = mapFriendlyError(res.status, code, errObj.message, errObj.details);

    if (res.status === 401 && path !== '/api/auth/login' && path !== '/api/auth/register') {
      window.dispatchEvent(new CustomEvent('rr:unauthorized'));
    }

    throw new ApiError(res.status, code, message, errObj.details || null);
  }

  return data;
}
