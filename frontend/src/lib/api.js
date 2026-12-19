const configuredApi = (import.meta.env.VITE_API_URL || '').trim().replace(/\/$/, '');
export const API_BASE = configuredApi ? `${configuredApi}/api` : '/api';

export function getStoredToken() {
  return localStorage.getItem('exaboost_token');
}

export function setStoredToken(token) {
  if (token) localStorage.setItem('exaboost_token', token);
  else localStorage.removeItem('exaboost_token');
}

export async function apiFetch(path, options = {}) {
  const token = getStoredToken();
  const isFormData = options.body instanceof FormData;

  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      body:
        options.body && !isFormData && typeof options.body !== 'string'
          ? JSON.stringify(options.body)
          : options.body,
    });
  } catch {
    const isProdBrowser =
      typeof window !== 'undefined' && !window.location.hostname.includes('localhost');
    if (isProdBrowser && !configuredApi) {
      throw new Error(
        'Backend URL is not configured (VITE_API_URL is missing in Vercel Environment Variables).'
      );
    }
    throw new Error(
      'Unable to reach the server. If hosted on Render Free Tier, wait 30–50 seconds for the server to wake up and try again.'
    );
  }

  if (res.status === 401 && !path.startsWith('/auth/login') && !path.startsWith('/auth/register')) {
    setStoredToken(null);
  }

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    const errBody = contentType.includes('application/json') ? await res.json() : { error: res.statusText };
    const err = new Error(errBody.error || 'Request failed');
    err.status = res.status;
    err.details = errBody.details;
    throw err;
  }

  if (contentType.includes('application/json')) {
    return res.json();
  }
  return res;
}
