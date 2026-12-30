/* =====================================================================
   CleanNeighbour — Shared Vanilla JavaScript Utilities
   Connects public pages, registration, login, and logout to the PHP API
   via window.CNApi (uses local demo data ONLY when API_BASE_URL is unset).
   ===================================================================== */

(function () {
  function qs(sel, root) { return (root || document).querySelector(sel); }
  function qsa(sel, root) { return Array.from((root || document).querySelectorAll(sel)); }

  function escapeHTML(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDate(iso) {
    if (!iso) return '-';
    const clean = String(iso).slice(0, 10);
    const parts = clean.split('-').map(Number);
    if (parts.length !== 3) return iso;
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function formatTime(t) {
    if (!t) return '-';
    const [hStr, mStr] = String(t).split(':');
    const h = Number(hStr);
    const m = Number(mStr || 0);
    if (Number.isNaN(h)) return t;
    const ampm = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${ampm}`;
  }

  function statusBadge(status) {
    if (status === 'Resolved' || status === 'Active') {
      return `<span class="badge badge-resolved">${escapeHTML(status)}</span>`;
    }
    if (status === 'In Progress') {
      return `<span class="badge badge-progress">${escapeHTML(status)}</span>`;
    }
    if (status === 'Inactive' || status === 'Suspended') {
      return `<span class="badge badge-neutral">${escapeHTML(status)}</span>`;
    }
    return `<span class="badge badge-pending">${escapeHTML(status)}</span>`;
  }

  function showToast(message, type) {
    let container = qs('.toast-container');
    if (!container) {
      container = document.createElement('div');
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = 'toast' + (type === 'error' ? ' toast-error' : type === 'info' ? ' toast-info' : '');
    toast.innerHTML = `<span>${escapeHTML(message)}</span><button type="button" class="toast-close" aria-label="Close">&times;</button>`;
    container.appendChild(toast);

    const remove = () => {
      toast.style.opacity = '0';
      setTimeout(() => toast.remove(), 180);
    };
    qs('.toast-close', toast).addEventListener('click', remove);
    setTimeout(remove, 4200);
  }

  function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add('open');
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('open');
  }

  function initGlobalUI() {
    // Public mobile navbar toggle
    const navToggle = qs('.nav-toggle');
    const navMenu = qs('.nav-menu');
    if (navToggle && navMenu) {
      navToggle.addEventListener('click', () => navMenu.classList.toggle('open'));
    }

    // Dashboard mobile sidebar toggle
    const sidebarToggle = qs('.sidebar-toggle');
    const sidebar = qs('.sidebar');
    const overlay = qs('.sidebar-overlay');
    if (sidebarToggle && sidebar && overlay) {
      const closeSidebar = () => {
        sidebar.classList.remove('open');
        overlay.classList.remove('open');
      };
      sidebarToggle.addEventListener('click', () => {
        sidebar.classList.toggle('open');
        overlay.classList.toggle('open');
      });
      overlay.addEventListener('click', closeSidebar);
    }

    // Password visibility toggles
    qsa('.password-toggle').forEach((btn) => {
      btn.addEventListener('click', () => {
        const input = btn.parentElement.querySelector('input');
        if (!input) return;
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
        btn.innerHTML = show
          ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>'
          : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
      });
    });

    // Dropdown toggles (Notifications & Profile)
    qsa('[data-dropdown-toggle]').forEach((trigger) => {
      trigger.addEventListener('click', (e) => {
        e.stopPropagation();
        const targetId = trigger.getAttribute('data-dropdown-toggle');
        const menu = document.getElementById(targetId);
        qsa('.dropdown-menu.open').forEach((m) => {
          if (m !== menu) m.classList.remove('open');
        });
        if (menu) menu.classList.toggle('open');
      });
    });

    document.addEventListener('click', () => {
      qsa('.dropdown-menu.open').forEach((m) => m.classList.remove('open'));
    });

    qsa('.dropdown-menu').forEach((m) => {
      m.addEventListener('click', (e) => e.stopPropagation());
    });

    // Modal close buttons & backdrop click
    qsa('[data-modal-close]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const modal = btn.closest('.modal-backdrop');
        if (modal) modal.classList.remove('open');
      });
    });
    qsa('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) backdrop.classList.remove('open');
      });
    });

    // Wire logout links to Firebase Auth or PHP logout endpoint when live API is enabled
    if (window.CNApi && window.CNApi.IS_LIVE_API) {
      qsa('a[href$="login.html"]').forEach((link) => {
        if (link.textContent.trim().toLowerCase() === 'logout') {
          link.addEventListener('click', async (e) => {
            e.preventDefault();
            try {
              if (window.CNApi.IS_EMBEDDED_AUTH && window.CNApi.getAuthBridge()) {
                await window.CNApi.getAuthBridge().logOut();
              } else {
                await window.CNApi.post('/auth/logout.php', {});
              }
            } catch (err) {
              // Proceed to login page regardless
            }
            window.location.href = link.getAttribute('href');
          });
        }
      });

      // Hide demo banner when connected to live backend
      qsa('.demo-banner').forEach((b) => {
        b.style.display = 'none';
      });
    }

    initPublicForms();
  }

  async function initPublicForms() {
    const api = window.CNApi;
    const isLive = Boolean(api && api.IS_LIVE_API);

    // Contact form
    const contactForm = document.getElementById('contactForm');
    if (contactForm) {
      contactForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = qs('#cName').value.trim();
        const email = qs('#cEmail').value.trim();
        const msg = qs('#cMessage').value.trim();
        const alertBox = qs('#contactAlert');
        if (name.length < 2 || !email.includes('@') || msg.length < 10) {
          alertBox.innerHTML = '<div class="alert alert-error">Please enter your name, a valid email address, and a message of at least 10 characters.</div>';
          return;
        }
        alertBox.innerHTML = '<div class="alert alert-success">Thank you! Your inquiry has been received. Our sanitation desk will respond shortly.</div>';
        contactForm.reset();
        showToast('Inquiry submitted successfully.');
      });
    }

    // Helper: inject a Google Sign-In button cleanly when running with Firebase Auth + Cloud SQL
    const isEmbeddedAuth = Boolean(api && api.IS_EMBEDDED_AUTH && api.getAuthBridge());
    function mountGoogleAuth(form, alertBox, targetRole) {
      if (!isEmbeddedAuth || !form) return;
      const card = form.closest('.auth-card');
      if (card) {
        qsa('.demo-box', card).forEach((el) => { el.style.display = 'none'; });
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-primary btn-block';
      btn.style.marginBottom = '12px';
      btn.textContent =
        targetRole === 'admin'
          ? 'Sign In with Google (Admin)'
          : targetRole === 'register'
            ? 'Continue with Google'
            : 'Sign In with Google';
      btn.addEventListener('click', async () => {
        api.setButtonLoading(btn, true, 'Signing in...');
        if (alertBox) alertBox.innerHTML = '';
        try {
          const bridge = api.getAuthBridge();
          await bridge.signInWithGoogle();
          const me = await api.get('/auth/me');
          if (targetRole === 'admin' && me.user.role !== 'admin') {
            await bridge.logOut();
            throw new Error('This Google account does not have administrator access yet.');
          }
          if (targetRole === 'register') {
            const areaSel = qs('#regArea');
            const nameInput = qs('#regName');
            if ((areaSel && areaSel.value) || (nameInput && nameInput.value.trim().length >= 2)) {
              await api.post('/auth/sync-profile', {
                full_name: nameInput ? nameInput.value.trim() : '',
                area: areaSel ? areaSel.value : 'Pampaimadu'
              });
            }
          }
          showToast('Signed in successfully.');
          window.location.href = targetRole === 'admin' ? 'admin/dashboard.html' : 'resident/dashboard.html';
        } catch (err) {
          if (alertBox) {
            alertBox.innerHTML = `<div class="alert alert-error">${escapeHTML(err.message || 'Sign-in failed.')}</div>`;
          }
        } finally {
          api.setButtonLoading(btn, false);
        }
      });

      form.style.display = 'none';
      form.parentElement.insertBefore(btn, form);
      if (targetRole === 'register') {
        const note = document.createElement('p');
        note.style.cssText = 'font-size:0.84rem;color:#64748b;margin:0 0 12px;';
        note.textContent = 'Sign in with your Google account to create your resident profile.';
        form.parentElement.insertBefore(note, btn);
      }
    }

    // Registration form (Resident only)
    const regForm = document.getElementById('registerForm');
    if (regForm) {
      mountGoogleAuth(regForm, qs('#registerAlert'), 'register');
      regForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const submitBtn = regForm.querySelector('button[type="submit"]');
        const full_name = qs('#regName').value.trim();
        const email = qs('#regEmail').value.trim().toLowerCase();
        const area = qs('#regArea').value;
        const password = qs('#regPassword').value;
        const confirm_password = qs('#regConfirm').value;
        const alertBox = qs('#registerAlert');

        const errors = [];
        if (full_name.length < 3) errors.push('Full name must be at least 3 characters.');
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('Enter a valid email address.');
        if (password.length < 6) errors.push('Password must be at least 6 characters.');
        if (password !== confirm_password) errors.push('Passwords do not match.');
        if (errors.length) {
          alertBox.innerHTML = `<div class="alert alert-error">${errors.map(escapeHTML).join('<br>')}</div>`;
          return;
        }

        if (isLive && !isEmbeddedAuth) {
          api.setButtonLoading(submitBtn, true, 'Creating account...');
          try {
            await api.post('/auth/register.php', { full_name, email, area, password, confirm_password });
            alertBox.innerHTML = '<div class="alert alert-success">Registration successful! Redirecting to login...</div>';
            showToast('Account created successfully.');
            setTimeout(() => { window.location.href = 'login.html'; }, 1000);
          } catch (err) {
            alertBox.innerHTML = `<div class="alert alert-error">${escapeHTML(err.message)}</div>`;
          } finally {
            api.setButtonLoading(submitBtn, false);
          }
          return;
        }

        // Demo fallback when API_BASE_URL is not configured yet
        const store = window.CNDemo.getStore();
        if (store.residents.some((r) => r.email.toLowerCase() === email)) {
          alertBox.innerHTML = '<div class="alert alert-error">An account with that email address already exists in demo records.</div>';
          return;
        }
        store.residents.unshift({
          id: 'RES-' + (101 + store.residents.length),
          fullName: full_name,
          email,
          area,
          phone: 'Not provided',
          registeredAt: window.CNDemo.addDaysISO(0),
          status: 'Active'
        });
        window.CNDemo.saveStore(store);
        alertBox.innerHTML = '<div class="alert alert-success">Registration successful (demo). Redirecting to login...</div>';
        showToast('Account created! Redirecting to sign in.');
        setTimeout(() => { window.location.href = 'login.html'; }, 1100);
      });
    }

    // Resident Login form
    const loginForm = document.getElementById('residentLoginForm');
    if (loginForm) {
      mountGoogleAuth(loginForm, qs('#loginAlert'), 'resident');
      loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const submitBtn = loginForm.querySelector('button[type="submit"]');
        const email = qs('#loginEmail').value.trim();
        const password = qs('#loginPassword').value;
        const alertBox = qs('#loginAlert');
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 4) {
          alertBox.innerHTML = '<div class="alert alert-error">Please enter a valid email address and password.</div>';
          return;
        }

        if (isLive && !isEmbeddedAuth) {
          api.setButtonLoading(submitBtn, true, 'Signing in...');
          try {
            await api.post('/auth/login.php', { email, password });
            showToast('Signed in successfully.');
            window.location.href = 'resident/dashboard.html';
          } catch (err) {
            alertBox.innerHTML = `<div class="alert alert-error">${escapeHTML(err.message)}</div>`;
          } finally {
            api.setButtonLoading(submitBtn, false);
          }
          return;
        }

        showToast('Signed in to Resident Portal (demo).');
        window.location.href = 'resident/dashboard.html';
      });
    }

    // Administrator Login form
    const adminLoginForm = document.getElementById('adminLoginForm');
    if (adminLoginForm) {
      mountGoogleAuth(adminLoginForm, qs('#adminLoginAlert'), 'admin');
      adminLoginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const submitBtn = adminLoginForm.querySelector('button[type="submit"]');
        const email = qs('#adminEmail').value.trim();
        const password = qs('#adminPassword').value;
        const alertBox = qs('#adminLoginAlert');
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 4) {
          alertBox.innerHTML = '<div class="alert alert-error">Please enter a valid administrator email and password.</div>';
          return;
        }

        if (isLive && !isEmbeddedAuth) {
          api.setButtonLoading(submitBtn, true, 'Signing in...');
          try {
            await api.post('/auth/admin-login.php', { email, password });
            showToast('Administrator signed in.');
            window.location.href = 'admin/dashboard.html';
          } catch (err) {
            alertBox.innerHTML = `<div class="alert alert-error">${escapeHTML(err.message)}</div>`;
          } finally {
            api.setButtonLoading(submitBtn, false);
          }
          return;
        }

        showToast('Signed in to Administrator Portal (demo).');
        window.location.href = 'admin/dashboard.html';
      });
    }

    // Public Collection Info schedule preview table
    const publicScheduleBody = document.getElementById('publicSchedulePreview');
    if (publicScheduleBody) {
      if (isLive) {
        publicScheduleBody.innerHTML = '<tr><td colspan="5" class="empty-state">Loading upcoming schedules...</td></tr>';
        try {
          const data = await api.get('/public/schedules.php');
          const rows = data.schedules || [];
          publicScheduleBody.innerHTML = rows.length
            ? rows.map((s) => `
                <tr>
                  <td><strong>${escapeHTML(s.area)}</strong></td>
                  <td>${escapeHTML(s.waste_type)}</td>
                  <td>${escapeHTML(s.collection_day)}</td>
                  <td class="mono">${formatDate(s.collection_date)}</td>
                  <td class="mono">${formatTime(s.start_time)} – ${formatTime(s.end_time)}</td>
                </tr>
              `).join('')
            : '<tr><td colspan="5" class="empty-state">No upcoming collection schedules published yet.</td></tr>';
        } catch (err) {
          publicScheduleBody.innerHTML = `<tr><td colspan="5" class="empty-state">${escapeHTML(err.message)}</td></tr>`;
        }
      } else if (window.CNDemo) {
        const store = window.CNDemo.getStore();
        publicScheduleBody.innerHTML = store.schedules.slice(0, 6).map((s) => `
          <tr>
            <td><strong>${escapeHTML(s.area)}</strong></td>
            <td>${escapeHTML(s.wasteType)}</td>
            <td>${escapeHTML(s.day)}</td>
            <td class="mono">${formatDate(s.date)}</td>
            <td class="mono">${formatTime(s.startTime)} – ${formatTime(s.endTime)}</td>
          </tr>
        `).join('');
      }
    }
  }

  document.addEventListener('DOMContentLoaded', initGlobalUI);

  window.CN = {
    qs,
    qsa,
    escapeHTML,
    formatDate,
    formatTime,
    statusBadge,
    showToast,
    openModal,
    closeModal
  };
})();
