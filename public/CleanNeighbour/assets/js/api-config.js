/* =====================================================================
   CleanNeighbour — Central API Configuration
   Supports two modes seamlessly:
   1. Cloud SQL + Express + Firebase Auth mode (active automatically inside
      the hosted full-stack preview via window.parent.CNAuthBridge)
   2. External PHP 8+ + Supabase PostgreSQL mode (for standalone XAMPP /
      Vercel + separate PHP hosting — configure API_BASE_URL below)
   ===================================================================== */

(function () {
  const DEFAULT_PLACEHOLDER = 'https://YOUR-PHP-BACKEND-DOMAIN.com/api';

  function getAuthBridge() {
    try {
      if (window.parent && window.parent !== window && window.parent.CNAuthBridge) {
        return window.parent.CNAuthBridge;
      }
      if (window.CNAuthBridge) return window.CNAuthBridge;
    } catch (e) {
      // Cross-origin parent iframe; ignore
    }
    return null;
  }

  const authBridge = getAuthBridge();
  const IS_EMBEDDED_AUTH = Boolean(authBridge);

  const API_BASE_URL = IS_EMBEDDED_AUTH
    ? '/api'
    : (window.CLEANNEIGHBOUR_API_URL || DEFAULT_PLACEHOLDER).replace(/\/+$/, '');

  const IS_LIVE_API = IS_EMBEDDED_AUTH || API_BASE_URL !== DEFAULT_PLACEHOLDER;

  let csrfToken = '';

  async function ensureCsrfToken() {
    if (!IS_LIVE_API || IS_EMBEDDED_AUTH) return '';
    if (csrfToken) return csrfToken;
    const res = await fetch(`${API_BASE_URL}/auth/csrf.php`, {
      method: 'GET',
      credentials: 'include',
      headers: { Accept: 'application/json' }
    });
    const data = await res.json();
    if (data && data.csrf_token) {
      csrfToken = data.csrf_token;
    }
    return csrfToken;
  }

  async function apiRequest(endpoint, options) {
    const opts = options || {};
    const method = (opts.method || 'GET').toUpperCase();
    const isMutating = !['GET', 'HEAD', 'OPTIONS'].includes(method);

    const headers = Object.assign(
      { Accept: 'application/json' },
      opts.body ? { 'Content-Type': 'application/json' } : {},
      opts.headers || {}
    );

    if (IS_EMBEDDED_AUTH) {
      const token = await authBridge.getIdToken();
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
    } else if (isMutating) {
      const token = await ensureCsrfToken();
      if (token) headers['X-CSRF-Token'] = token;
    }

    const res = await fetch(`${API_BASE_URL}${endpoint}`, {
      method,
      credentials: IS_EMBEDDED_AUTH ? 'same-origin' : 'include',
      headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });

    let payload = null;
    try {
      payload = await res.json();
    } catch (e) {
      payload = { ok: false, error: `Unexpected server response (${res.status}).` };
    }

    if (payload && payload.csrf_token) {
      csrfToken = payload.csrf_token;
    }

    if (!res.ok || (payload && payload.ok === false)) {
      const err = new Error((payload && payload.error) || `Request failed (${res.status}).`);
      err.status = res.status;
      err.payload = payload;
      throw err;
    }

    return payload;
  }

  function setButtonLoading(btn, isLoading, loadingText) {
    if (!btn) return;
    if (isLoading) {
      btn.dataset.originalText = btn.textContent;
      btn.textContent = loadingText || 'Please wait...';
      btn.disabled = true;
    } else {
      btn.textContent = btn.dataset.originalText || btn.textContent;
      btn.disabled = false;
    }
  }

  window.CNApi = {
    API_BASE_URL,
    IS_LIVE_API,
    IS_EMBEDDED_AUTH,
    getAuthBridge,
    ensureCsrfToken,
    request: apiRequest,
    get: (endpoint) => apiRequest(endpoint, { method: 'GET' }),
    post: (endpoint, body) => apiRequest(endpoint, { method: 'POST', body }),
    put: (endpoint, body) => apiRequest(endpoint, { method: 'PUT', body }),
    patch: (endpoint, body) => apiRequest(endpoint, { method: 'PATCH', body }),
    del: (endpoint) => apiRequest(endpoint, { method: 'DELETE' }),
    setButtonLoading
  };
})();
