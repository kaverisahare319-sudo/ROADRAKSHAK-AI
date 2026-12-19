const RAW_API_URL = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
const isLocalHostApi = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(RAW_API_URL);
const isBrowserLocalHost =
  typeof window !== 'undefined' &&
  ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);

const BASE = import.meta.env.PROD && isLocalHostApi && !isBrowserLocalHost ? '' : RAW_API_URL;
export const IS_MOCK_MODE = String(import.meta.env.VITE_USE_MOCK || 'false').toLowerCase() === 'true';

export function getApiBaseUrl() {
  return BASE;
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
    return `Backend API server error (${status}). Ensure the API server and MongoDB are running and properly configured.`;
  }
  return serverMessage || `Request failed (${status})`;
}

export async function apiRequest(path, options = {}) {
  const headers = new Headers(options.headers || {});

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
  const isJson = contentType.toLowerCase().includes('application/json');
  const data = isJson ? await res.json().catch(() => null) : null;

  if (!res.ok) {
    const errObj = data?.error || {};
    const isEmptyProxyError = !data && (res.status === 500 || res.status === 502 || res.status === 504);
    const code = errObj.code || (res.status === 413 ? 'FILE_TOO_LARGE' : 'API_ERROR');
    const message = mapFriendlyError(res.status, code, errObj.message, errObj.details);

    const err = new ApiError(res.status, code, message, errObj.details || null);
    err.isEmptyProxyError = isEmptyProxyError;
    throw err;
  }

  if (!isJson || data === null) {
    throw new ApiError(
      res.status || 502,
      'INVALID_API_RESPONSE',
      `Expected JSON from API (${BASE || 'same-origin'}${path}), but received "${contentType || 'empty response'}".`
    );
  }

  return data;
}
