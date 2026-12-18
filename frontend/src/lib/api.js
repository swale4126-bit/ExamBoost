export const API_BASE = `${(import.meta.env.VITE_API_URL || '').replace(/\/$/, '')}/api`;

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

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    body:
      options.body && !isFormData && typeof options.body !== 'string'
        ? JSON.stringify(options.body)
        : options.body,
  });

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
