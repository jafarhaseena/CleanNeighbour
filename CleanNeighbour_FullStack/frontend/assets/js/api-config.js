/* =====================================================================
   CleanNeighbour — Central PHP Backend API Configuration
   Hosted Frontend: Vercel (HTML5 + CSS3 + Vanilla JS)
   Hosted Backend:  Separate PHP 8+ server connected to Supabase PostgreSQL

   IMPORTANT:
   - Never put Supabase database passwords or service keys in this file!
   - Only configure the PUBLIC URL of your PHP API below.
   - Local XAMPP example:  "http://localhost/CleanNeighbour/backend/api"
   - Production example:   "https://api.yourdomain.com/api"
   ===================================================================== */

(function () {
  const DEFAULT_PLACEHOLDER = 'https://YOUR-PHP-BACKEND-DOMAIN.com/api';

  // Replace this URL after deploying your PHP backend (or set window.CLEANNEIGHBOUR_API_URL before loading)
  const API_BASE_URL = (window.CLEANNEIGHBOUR_API_URL || DEFAULT_PLACEHOLDER).replace(/\/+$/, '');

  // Live API mode activates automatically once a real PHP backend URL is configured
  const IS_LIVE_API = API_BASE_URL !== DEFAULT_PLACEHOLDER;

  let csrfToken = '';

  async function ensureCsrfToken() {
    if (!IS_LIVE_API) return '';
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

    if (isMutating) {
      const token = await ensureCsrfToken();
      if (token) headers['X-CSRF-Token'] = token;
    }

    const res = await fetch(`${API_BASE_URL}${endpoint}`, {
      method,
      credentials: 'include', // Sends PHP session cookie across HTTPS origins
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
