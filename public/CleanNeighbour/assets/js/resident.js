/* =====================================================================
   CleanNeighbour — Resident Portal Interactions (Vanilla JS)
   Connects all 9 resident pages to the PHP + Supabase REST API when
   window.CNApi.IS_LIVE_API is true; preserves local demo otherwise.
   ===================================================================== */

(function () {
  async function initResident() {
    const page = document.body.getAttribute('data-page');
    if (!page || !page.startsWith('res-')) return;

    const { qs, qsa, escapeHTML, formatDate, formatTime, statusBadge, showToast } = window.CN;
    const api = window.CNApi;
    const isLive = Boolean(api && api.IS_LIVE_API);

    function handleAuthRedirect(err) {
      if (err && (err.status === 401 || err.status === 403)) {
        window.location.href = '../login.html';
        return true;
      }
      return false;
    }

    function updateHeaderUser(user) {
      if (!user) return;
      const name = user.full_name || user.fullName || 'Resident';
      const email = user.email || '';
      const initials = name.split(/\s+/).map((p) => p[0] || '').join('').slice(0, 2).toUpperCase() || 'RS';
      qsa('.sidebar-user-name').forEach((el) => { el.textContent = name; });
      qsa('.sidebar-user-email').forEach((el) => { el.textContent = email; });
      qsa('.topbar-welcome').forEach((el) => { el.innerHTML = `Welcome, <strong>${escapeHTML(name)}</strong>`; });
      qsa('.profile-name-text').forEach((el) => { el.textContent = name.split(' ')[0]; });
      qsa('.avatar-circle').forEach((el) => { el.textContent = initials; });
    }

    function renderUnreadAndDropdown(items) {
      const unread = items.filter((n) => !(n.is_read ?? n.read)).length;
      qsa('[data-res-unread]').forEach((el) => {
        el.textContent = unread;
        el.style.display = unread > 0 ? 'inline-flex' : 'none';
      });
      const ddList = qs('#resNotifDropdownList');
      if (ddList) {
        ddList.innerHTML = items.length
          ? items.slice(0, 4).map((n) => {
              const isRead = Boolean(n.is_read ?? n.read);
              return `
                <a href="notifications.html" class="dropdown-item" style="${isRead ? '' : 'background:#f0fdf4;'}">
                  <strong style="display:block;font-size:0.83rem;">${escapeHTML(n.title)}</strong>
                  <span style="font-size:0.78rem;color:#64748b;">${escapeHTML(String(n.message || '').slice(0, 68))}</span>
                </a>
              `;
            }).join('')
          : '<div class="dropdown-item">No notifications yet.</div>';
      }
    }

    // ---- LIVE API MODE ----
    if (isLive) {
      try {
        if (api.IS_EMBEDDED_AUTH && page !== 'res-dashboard' && page !== 'res-profile') {
          try {
            const me = await api.get('/auth/me');
            updateHeaderUser(me.user);
          } catch (authErr) {
            if (handleAuthRedirect(authErr)) return;
          }
        }
        if (page === 'res-dashboard') {
          const data = await api.get('/resident/dashboard.php');
          updateHeaderUser(data.user);
          renderUnreadAndDropdown(data.recent_notifications || []);
          qs('#statTotal').textContent = data.stats.total_complaints;
          qs('#statPending').textContent = data.stats.pending_complaints;
          qs('#statUpcoming').textContent = data.stats.upcoming_collections;
          qs('#statResolved').textContent = data.stats.resolved_complaints;

          const next = data.next_collection;
          if (next && qs('#nextCollectionBox')) {
            qs('#nextCollectionBox').innerHTML = `
              <div>
                <span class="next-kicker">NEXT COLLECTION FOR ${escapeHTML(String(next.area).toUpperCase())}</span>
                <h3>${escapeHTML(next.waste_type)} — ${escapeHTML(next.collection_day)}</h3>
                <p>${formatDate(next.collection_date)} · ${formatTime(next.start_time)} – ${formatTime(next.end_time)} · ${escapeHTML(next.description || 'Place bins outside on time.')}</p>
              </div>
              <a href="schedules.html" class="btn btn-accent">View Full Schedule</a>
            `;
          }
          qs('#resDashSchedules').innerHTML = (data.upcoming_schedules || []).map((s) => `
            <tr><td><strong>${escapeHTML(s.area)}</strong></td><td>${escapeHTML(s.waste_type)}</td><td>${escapeHTML(s.collection_day)}</td><td class="mono">${formatDate(s.collection_date)}</td><td class="mono">${formatTime(s.start_time)} – ${formatTime(s.end_time)}</td></tr>
          `).join('') || '<tr><td colspan="5" class="empty-state">No upcoming schedules yet.</td></tr>';

          qs('#resDashComplaints').innerHTML = (data.recent_complaints || []).map((c) => `
            <tr><td class="mono">#${escapeHTML(c.complaint_id)}</td><td>${escapeHTML(c.subject)}</td><td>${statusBadge(c.status)}</td><td><a href="complaint-details.html?id=${encodeURIComponent(c.complaint_id)}" class="btn btn-outline btn-sm">View</a></td></tr>
          `).join('') || '<tr><td colspan="4" class="empty-state">No complaints submitted yet.</td></tr>';

          qs('#resDashNotifs').innerHTML = (data.recent_notifications || []).slice(0, 3).map((n) => `
            <li class="notif-row ${n.is_read ? '' : 'unread'}"><div><div class="notif-title">${escapeHTML(n.title)}</div><p class="notif-body">${escapeHTML(n.message)}</p><span class="notif-time">${formatDate(n.created_at)}</span></div></li>
          `).join('') || '<li class="empty-state">No notifications yet.</li>';
        }

        if (page === 'res-schedules') {
          const searchInput = qs('#schSearch');
          const areaSel = qs('#schArea');
          const typeSel = qs('#schType');
          const daySel = qs('#schDay');
          const tbody = qs('#resScheduleTableBody');
          const countEl = qs('#resScheduleCount');

          const load = async () => {
            tbody.innerHTML = '<tr><td colspan="6" class="empty-state">Loading schedules...</td></tr>';
            const params = new URLSearchParams({
              q: searchInput.value.trim(),
              area: areaSel.value,
              waste_type: typeSel.value,
              collection_day: daySel.value
            });
            const data = await api.get('/resident/schedules.php?' + params.toString());
            const rows = data.schedules || [];
            countEl.textContent = `${rows.length} schedule(s) found`;
            tbody.innerHTML = rows.length
              ? rows.map((s) => `
                  <tr><td><strong>${escapeHTML(s.area)}</strong></td><td>${escapeHTML(s.waste_type)}</td><td>${escapeHTML(s.collection_day)}</td><td class="mono">${formatDate(s.collection_date)}</td><td class="mono">${formatTime(s.start_time)} – ${formatTime(s.end_time)}</td><td>${escapeHTML(s.description || 'Standard curbside pickup.')}</td></tr>
                `).join('')
              : '<tr><td colspan="6" class="empty-state">No schedules match your filter.</td></tr>';
          };

          [searchInput, areaSel, typeSel, daySel].forEach((el) => el.addEventListener('change', load));
          searchInput.addEventListener('input', load);
          qs('#schResetBtn').addEventListener('click', () => {
            searchInput.value = ''; areaSel.value = ''; typeSel.value = ''; daySel.value = ''; load();
          });
          await load();
        }

        if (page === 'res-reminders') {
          const data = await api.get('/resident/reminders.php');
          const rows = data.reminders || [];
          qs('#remindersGrid').innerHTML = rows.length
            ? rows.map((s) => {
                const days = Number(s.days_remaining);
                const dayLabel = days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`;
                return `
                  <article class="reminder-card">
                    <div class="reminder-top"><div><h3 style="margin-bottom:4px;">${escapeHTML(s.waste_type)}</h3><p style="margin:0;font-size:0.86rem;">${escapeHTML(s.area)} · ${escapeHTML(s.collection_day)}</p></div><span class="reminder-days">${escapeHTML(dayLabel)}</span></div>
                    <p style="margin:0;font-size:0.88rem;">${escapeHTML(s.description || 'Place covered bins outside before collection time.')}</p>
                    <div class="reminder-meta">
                      <div><span>Collection Date</span><strong class="mono">${formatDate(s.collection_date)}</strong></div>
                      <div><span>Pickup Window</span><strong class="mono">${formatTime(s.start_time)} – ${formatTime(s.end_time)}</strong></div>
                      <div><span>Reminder Type</span><strong>${escapeHTML(s.reminder_window)}</strong></div>
                      <div><span>Schedule ID</span><strong class="mono">#${escapeHTML(s.schedule_id)}</strong></div>
                    </div>
                  </article>
                `;
              }).join('')
            : '<div class="empty-state">No upcoming reminders within the next 7 days.</div>';
        }

        if (page === 'res-report') {
          const form = qs('#reportComplaintForm');
          form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const submitBtn = form.querySelector('button[type="submit"]');
            const alertBox = qs('#reportAlert');
            api.setButtonLoading(submitBtn, true, 'Submitting...');
            try {
              const res = await api.post('/resident/complaints.php', {
                area: qs('#cmpArea').value,
                waste_type: qs('#cmpType').value,
                expected_collection_date: qs('#cmpDate').value,
                subject: qs('#cmpSubject').value.trim(),
                description: qs('#cmpDesc').value.trim()
              });
              alertBox.innerHTML = `<div class="alert alert-success">${escapeHTML(res.message)}</div>`;
              showToast(res.message);
              setTimeout(() => { window.location.href = `complaint-details.html?id=${encodeURIComponent(res.complaint.complaint_id)}`; }, 900);
            } catch (err) {
              if (!handleAuthRedirect(err)) {
                alertBox.innerHTML = `<div class="alert alert-error">${escapeHTML(err.message)}</div>`;
              }
            } finally {
              api.setButtonLoading(submitBtn, false);
            }
          });
        }

        if (page === 'res-complaints') {
          const search = qs('#myCmpSearch');
          const statusSel = qs('#myCmpStatus');
          const tbody = qs('#myComplaintsBody');
          const load = async () => {
            const params = new URLSearchParams({ q: search.value.trim(), status: statusSel.value });
            const data = await api.get('/resident/complaints.php?' + params.toString());
            qs('#myTotal').textContent = data.stats.total;
            qs('#myPending').textContent = data.stats.pending;
            qs('#myProgress').textContent = data.stats.in_progress;
            qs('#myResolved').textContent = data.stats.resolved;
            const rows = data.complaints || [];
            tbody.innerHTML = rows.length
              ? rows.map((c) => `
                  <tr><td class="mono"><strong>#${escapeHTML(c.complaint_id)}</strong></td><td><strong>${escapeHTML(c.subject)}</strong><div style="font-size:0.82rem;color:#64748b;">${escapeHTML(String(c.description).slice(0, 70))}</div></td><td class="mono">${formatDate(c.created_at)}</td><td>${escapeHTML(c.area)}</td><td>${statusBadge(c.status)}</td><td><a href="complaint-details.html?id=${encodeURIComponent(c.complaint_id)}" class="btn btn-outline btn-sm">View Details</a></td></tr>
                `).join('')
              : '<tr><td colspan="6" class="empty-state">No complaints found.</td></tr>';
          };
          search.addEventListener('input', load);
          statusSel.addEventListener('change', load);
          await load();
        }

        if (page === 'res-complaint-details') {
          const id = new URLSearchParams(window.location.search).get('id');
          const data = await api.get('/resident/complaint-details.php?id=' + encodeURIComponent(id || '0'));
          const c = data.complaint;
          qs('#detailIdTitle').textContent = `Complaint #${c.complaint_id}`;
          qs('#detailStatusBadge').innerHTML = statusBadge(c.status);
          qs('#dId').textContent = '#' + c.complaint_id;
          qs('#dArea').textContent = c.area;
          qs('#dType').textContent = c.waste_type;
          qs('#dSubmitted').textContent = formatDate(c.created_at);
          qs('#dExpected').textContent = formatDate(c.expected_collection_date);
          qs('#dSubject').textContent = c.subject;
          qs('#dDesc').textContent = c.description;
          qs('#dAdminNote').textContent = c.admin_comment || 'Waiting for administrator review.';
          qs('#dTimeline').innerHTML = (data.history || []).map((h) => `
            <li class="timeline-item"><span class="timeline-dot ${h.new_status === 'Pending' ? 'pending' : h.new_status === 'In Progress' ? 'progress' : ''}"></span><strong style="display:block;font-size:0.92rem;">${escapeHTML(h.new_status)}</strong><p style="margin:2px 0;font-size:0.86rem;">${escapeHTML(h.admin_comment || '')}</p><span class="mono" style="font-size:0.75rem;color:#64748b;">${formatDate(h.created_at)}</span></li>
          `).join('');
        }

        if (page === 'res-notifications') {
          const listEl = qs('#resNotificationsList');
          const countEl = qs('#resNotifUnreadLabel');
          const load = async () => {
            const data = await api.get('/resident/notifications.php');
            const rows = data.notifications || [];
            renderUnreadAndDropdown(rows);
            countEl.textContent = `${data.unread_count} unread notification(s)`;
            listEl.innerHTML = rows.length
              ? rows.map((n) => `
                  <li class="notif-row ${n.is_read ? '' : 'unread'}">
                    <div><div class="notif-title">${escapeHTML(n.title)}</div><p class="notif-body">${escapeHTML(n.message)}</p><span class="notif-time">${escapeHTML(String(n.notification_type).replace(/_/g, ' ').toUpperCase())} · ${formatDate(n.created_at)}</span></div>
                    ${n.is_read ? '' : `<button type="button" class="btn btn-outline btn-sm" data-mark-read="${escapeHTML(n.notification_id)}">Mark as Read</button>`}
                  </li>
                `).join('')
              : '<li class="empty-state">No notifications yet.</li>';
            qsa('[data-mark-read]', listEl).forEach((btn) => {
              btn.addEventListener('click', async () => {
                await api.patch('/resident/notifications.php', { action: 'mark_read', notification_id: Number(btn.getAttribute('data-mark-read')) });
                showToast('Notification marked as read.');
                load();
              });
            });
          };
          qs('#markAllResRead').addEventListener('click', async () => {
            await api.patch('/resident/notifications.php', { action: 'mark_all' });
            showToast('All notifications marked as read.');
            load();
          });
          await load();
        }

        if (page === 'res-profile') {
          const data = await api.get('/resident/profile.php');
          const p = data.profile;
          updateHeaderUser(p);
          qs('#profName').value = p.full_name;
          qs('#profEmail').value = p.email;
          qs('#profPhone').value = p.phone || '';
          qs('#profArea').value = p.area || 'Pampaimadu';
          qs('#profRoleLabel').textContent = p.role;
          qs('#profDateLabel').textContent = formatDate(p.created_at);
          qs('#profDisplayName').textContent = p.full_name;

          qs('#profileForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            try {
              const res = await api.put('/resident/profile.php', {
                full_name: qs('#profName').value.trim(),
                phone: qs('#profPhone').value.trim(),
                area: qs('#profArea').value
              });
              updateHeaderUser(res.profile);
              qs('#profDisplayName').textContent = res.profile.full_name;
              qs('#profileAlert').innerHTML = '<div class="alert alert-success">Profile updated successfully.</div>';
              showToast('Profile saved.');
            } catch (err) {
              qs('#profileAlert').innerHTML = `<div class="alert alert-error">${escapeHTML(err.message)}</div>`;
            }
          });
        }

        if (page === 'res-password') {
          qs('#changePassForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const alertBox = qs('#passAlert');
            try {
              const res = await api.post('/resident/change-password.php', {
                current_password: qs('#curPass').value,
                new_password: qs('#newPass').value,
                confirm_password: qs('#confPass').value
              });
              alertBox.innerHTML = `<div class="alert alert-success">${escapeHTML(res.message)}</div>`;
              qs('#changePassForm').reset();
              showToast(res.message);
            } catch (err) {
              alertBox.innerHTML = `<div class="alert alert-error">${escapeHTML(err.message)}</div>`;
            }
          });
        }
      } catch (err) {
        if (!handleAuthRedirect(err)) {
          showToast(err.message || 'Unable to reach PHP backend.', 'error');
        }
      }
      return;
    }

    // ---- LOCAL DEMO FALLBACK MODE (active until API_BASE_URL is configured) ----
    const store = window.CNDemo.getStore();
    updateHeaderUser(store.currentResident);
    const getMyNotifs = (s) => s.residentNotifications.filter(
      (n) => (n.userId ? n.userId === s.currentResident.id : s.currentResident.id === 'RES-101')
    );
    renderUnreadAndDropdown(getMyNotifs(store));

    if (page === 'res-dashboard') {
      const myComplaints = store.complaints.filter((c) => c.residentId === store.currentResident.id);
      qs('#statTotal').textContent = myComplaints.length;
      qs('#statPending').textContent = myComplaints.filter((c) => c.status === 'Pending').length;
      qs('#statUpcoming').textContent = store.schedules.length;
      qs('#statResolved').textContent = myComplaints.filter((c) => c.status === 'Resolved').length;

      const sorted = [...store.schedules].sort((a, b) => a.date.localeCompare(b.date));
      const next = sorted.find((s) => s.area === store.currentResident.area) || sorted[0];
      if (next && qs('#nextCollectionBox')) {
        qs('#nextCollectionBox').innerHTML = `
          <div><span class="next-kicker">NEXT COLLECTION FOR ${escapeHTML(next.area.toUpperCase())}</span><h3>${escapeHTML(next.wasteType)} — ${escapeHTML(next.day)}</h3><p>${formatDate(next.date)} · ${formatTime(next.startTime)} – ${formatTime(next.endTime)} · ${escapeHTML(next.notes)}</p></div>
          <a href="schedules.html" class="btn btn-accent">View Full Schedule</a>
        `;
      }
      qs('#resDashSchedules').innerHTML = sorted.slice(0, 5).map((s) => `
        <tr><td><strong>${escapeHTML(s.area)}</strong></td><td>${escapeHTML(s.wasteType)}</td><td>${escapeHTML(s.day)}</td><td class="mono">${formatDate(s.date)}</td><td class="mono">${formatTime(s.startTime)} – ${formatTime(s.endTime)}</td></tr>
      `).join('');
      qs('#resDashComplaints').innerHTML = myComplaints.slice(0, 4).map((c) => `
        <tr><td class="mono">${escapeHTML(c.id)}</td><td>${escapeHTML(c.subject)}</td><td>${statusBadge(c.status)}</td><td><a href="complaint-details.html?id=${encodeURIComponent(c.id)}" class="btn btn-outline btn-sm">View</a></td></tr>
      `).join('');
      const myNotifs = getMyNotifs(store);
      qs('#resDashNotifs').innerHTML = myNotifs.slice(0, 3).map((n) => `
        <li class="notif-row ${n.read ? '' : 'unread'}"><div><div class="notif-title">${escapeHTML(n.title)}</div><p class="notif-body">${escapeHTML(n.message)}</p><span class="notif-time">${formatDate(n.date)}${n.read ? '' : ' · Unread'}</span></div></li>
      `).join('') || '<li class="empty-state">No notifications yet.</li>';
    }

    if (page === 'res-schedules') {
      const searchInput = qs('#schSearch');
      const areaSel = qs('#schArea');
      const typeSel = qs('#schType');
      const daySel = qs('#schDay');
      const tbody = qs('#resScheduleTableBody');
      const countEl = qs('#resScheduleCount');
      const render = () => {
        const q = (searchInput.value || '').toLowerCase();
        const rows = store.schedules.filter((s) =>
          (!q || `${s.area} ${s.wasteType} ${s.day} ${s.notes}`.toLowerCase().includes(q)) &&
          (!areaSel.value || s.area === areaSel.value) &&
          (!typeSel.value || s.wasteType === typeSel.value) &&
          (!daySel.value || s.day === daySel.value)
        ).sort((x, y) => x.date.localeCompare(y.date));
        countEl.textContent = `${rows.length} schedule(s) found`;
        tbody.innerHTML = rows.length
          ? rows.map((s) => `<tr><td><strong>${escapeHTML(s.area)}</strong></td><td>${escapeHTML(s.wasteType)}</td><td>${escapeHTML(s.day)}</td><td class="mono">${formatDate(s.date)}</td><td class="mono">${formatTime(s.startTime)} – ${formatTime(s.endTime)}</td><td>${escapeHTML(s.notes)}</td></tr>`).join('')
          : '<tr><td colspan="6" class="empty-state">No schedules match your filter.</td></tr>';
      };
      [searchInput, areaSel, typeSel, daySel].forEach((el) => { el.addEventListener('input', render); el.addEventListener('change', render); });
      qs('#schResetBtn').addEventListener('click', () => { searchInput.value = ''; areaSel.value = ''; typeSel.value = ''; daySel.value = ''; render(); });
      render();
    }

    if (page === 'res-reminders') {
      const today = new Date(); today.setHours(0, 0, 0, 0);
      qs('#remindersGrid').innerHTML = [...store.schedules].sort((a, b) => a.date.localeCompare(b.date)).map((s) => {
        const [y, m, d] = s.date.split('-').map(Number);
        const diff = Math.round((new Date(y, m - 1, d) - today) / 86400000);
        const dayLabel = diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : diff > 1 ? `In ${diff} days` : 'Passed';
        return `<article class="reminder-card"><div class="reminder-top"><div><h3 style="margin-bottom:4px;">${escapeHTML(s.wasteType)}</h3><p style="margin:0;font-size:0.86rem;">${escapeHTML(s.area)} · ${escapeHTML(s.day)}</p></div><span class="reminder-days">${escapeHTML(dayLabel)}</span></div><p style="margin:0;font-size:0.88rem;">${escapeHTML(s.notes)}</p><div class="reminder-meta"><div><span>Collection Date</span><strong class="mono">${formatDate(s.date)}</strong></div><div><span>Pickup Window</span><strong class="mono">${formatTime(s.startTime)} – ${formatTime(s.endTime)}</strong></div><div><span>Reminder Type</span><strong>${diff <= 1 ? '24-Hour Reminder' : '7-Day Reminder'}</strong></div><div><span>Schedule ID</span><strong class="mono">${escapeHTML(s.id)}</strong></div></div></article>`;
      }).join('');
    }

    if (page === 'res-report') {
      const fileInput = qs('#cmpImage');
      const fileLabel = qs('#cmpImageLabel');
      if (fileInput && fileLabel) {
        fileInput.addEventListener('change', () => {
          fileLabel.textContent = fileInput.files?.[0] ? `Selected file: ${fileInput.files[0].name}` : 'Click to attach an optional photo (JPG/PNG)';
        });
      }
      qs('#reportComplaintForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const area = qs('#cmpArea').value;
        const wasteType = qs('#cmpType').value;
        const expectedDate = qs('#cmpDate').value;
        const subject = qs('#cmpSubject').value.trim();
        const description = qs('#cmpDesc').value.trim();
        const alertBox = qs('#reportAlert');
        if (!area || !wasteType || !expectedDate || subject.length < 4 || description.length < 12) {
          alertBox.innerHTML = '<div class="alert alert-error">Please complete all required fields (subject min 4 chars, description min 12 chars).</div>';
          return;
        }
        const fresh = window.CNDemo.getStore();
        const newId = 'CMP-' + (1043 + fresh.complaints.length);
        const todayISO = window.CNDemo.addDaysISO(0);
        fresh.complaints.unshift({ id: newId, residentId: fresh.currentResident.id, residentName: fresh.currentResident.fullName, residentEmail: fresh.currentResident.email, area, wasteType, expectedDate, subject, description, status: 'Pending', adminNote: 'Waiting for review.', submittedAt: todayISO, history: [{ status: 'Pending', date: todayISO, note: 'Complaint submitted by resident.' }] });
        fresh.residentNotifications.unshift({ id: 'N-RES-' + Date.now(), userId: fresh.currentResident.id, type: 'confirmation', title: `Complaint ${newId} Submitted`, message: `Received for ${area}.`, date: todayISO, read: false });
        fresh.adminNotifications.unshift({ id: 'N-ADM-' + Date.now(), type: 'complaint', title: `New Complaint ${newId}`, message: `${subject} (${area})`, date: todayISO, read: false });
        window.CNDemo.saveStore(fresh);
        alertBox.innerHTML = `<div class="alert alert-success">Complaint <strong>${newId}</strong> submitted (demo).</div>`;
        showToast(`Complaint ${newId} submitted!`);
        setTimeout(() => { window.location.href = `complaint-details.html?id=${encodeURIComponent(newId)}`; }, 900);
      });
    }

    if (page === 'res-complaints') {
      const myComplaints = store.complaints.filter((c) => c.residentId === store.currentResident.id);
      qs('#myTotal').textContent = myComplaints.length;
      qs('#myPending').textContent = myComplaints.filter((c) => c.status === 'Pending').length;
      qs('#myProgress').textContent = myComplaints.filter((c) => c.status === 'In Progress').length;
      qs('#myResolved').textContent = myComplaints.filter((c) => c.status === 'Resolved').length;
      const search = qs('#myCmpSearch');
      const statusSel = qs('#myCmpStatus');
      const tbody = qs('#myComplaintsBody');
      const render = () => {
        const q = (search.value || '').toLowerCase();
        const rows = myComplaints.filter((c) => (!q || `${c.id} ${c.subject} ${c.area}`.toLowerCase().includes(q)) && (!statusSel.value || c.status === statusSel.value));
        tbody.innerHTML = rows.length
          ? rows.map((c) => `<tr><td class="mono"><strong>${escapeHTML(c.id)}</strong></td><td><strong>${escapeHTML(c.subject)}</strong></td><td class="mono">${formatDate(c.submittedAt)}</td><td>${escapeHTML(c.area)}</td><td>${statusBadge(c.status)}</td><td><a href="complaint-details.html?id=${encodeURIComponent(c.id)}" class="btn btn-outline btn-sm">View Details</a></td></tr>`).join('')
          : '<tr><td colspan="6" class="empty-state">No complaints found.</td></tr>';
      };
      search.addEventListener('input', render);
      statusSel.addEventListener('change', render);
      render();
    }

    if (page === 'res-complaint-details') {
      const id = new URLSearchParams(window.location.search).get('id');
      const mine = store.complaints.filter((c) => c.residentId === store.currentResident.id);
      const cmp = mine.find((c) => c.id === id) || mine[0];
      if (!cmp) return;
      qs('#detailIdTitle').textContent = `Complaint ${cmp.id}`;
      qs('#detailStatusBadge').innerHTML = statusBadge(cmp.status);
      qs('#dId').textContent = cmp.id; qs('#dArea').textContent = cmp.area; qs('#dType').textContent = cmp.wasteType;
      qs('#dSubmitted').textContent = formatDate(cmp.submittedAt); qs('#dExpected').textContent = formatDate(cmp.expectedDate);
      qs('#dSubject').textContent = cmp.subject; qs('#dDesc').textContent = cmp.description;
      qs('#dAdminNote').textContent = cmp.adminNote || 'Waiting for administrator review.';
      qs('#dTimeline').innerHTML = (cmp.history || []).map((h) => `<li class="timeline-item"><span class="timeline-dot ${h.status === 'Pending' ? 'pending' : h.status === 'In Progress' ? 'progress' : ''}"></span><strong style="display:block;font-size:0.92rem;">${escapeHTML(h.status)}</strong><p style="margin:2px 0;font-size:0.86rem;">${escapeHTML(h.note)}</p><span class="mono" style="font-size:0.75rem;color:#64748b;">${formatDate(h.date)}</span></li>`).join('');
    }

    if (page === 'res-notifications') {
      const listEl = qs('#resNotificationsList');
      const countEl = qs('#resNotifUnreadLabel');
      const render = () => {
        const s = window.CNDemo.getStore();
        const mine = getMyNotifs(s);
        renderUnreadAndDropdown(mine);
        countEl.textContent = `${mine.filter((n) => !n.read).length} unread notification(s)`;
        listEl.innerHTML = mine.length
          ? mine.map((n) => `<li class="notif-row ${n.read ? '' : 'unread'}"><div><div class="notif-title">${escapeHTML(n.title)}</div><p class="notif-body">${escapeHTML(n.message)}</p><span class="notif-time">${escapeHTML(n.type.toUpperCase())} · ${formatDate(n.date)}</span></div>${n.read ? '' : `<button type="button" class="btn btn-outline btn-sm" data-mark-read="${escapeHTML(n.id)}">Mark as Read</button>`}</li>`).join('')
          : '<li class="empty-state">No notifications yet.</li>';
        qsa('[data-mark-read]', listEl).forEach((btn) => {
          btn.addEventListener('click', () => {
            const fresh = window.CNDemo.getStore();
            const item = fresh.residentNotifications.find((x) => x.id === btn.getAttribute('data-mark-read'));
            if (item) item.read = true;
            window.CNDemo.saveStore(fresh); render(); showToast('Notification marked as read.');
          });
        });
      };
      qs('#markAllResRead').addEventListener('click', () => {
        const fresh = window.CNDemo.getStore();
        getMyNotifs(fresh).forEach((x) => { x.read = true; });
        window.CNDemo.saveStore(fresh); render(); showToast('All notifications marked as read.');
      });
      render();
    }

    if (page === 'res-profile') {
      const r = store.currentResident;
      qs('#profName').value = r.fullName; qs('#profEmail').value = r.email; qs('#profPhone').value = r.phone || '';
      qs('#profArea').value = r.area; qs('#profRoleLabel').textContent = r.role; qs('#profDateLabel').textContent = formatDate(r.registeredAt);
      qs('#profDisplayName').textContent = r.fullName;
      qs('#profileForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const fresh = window.CNDemo.getStore();
        fresh.currentResident.fullName = qs('#profName').value.trim();
        fresh.currentResident.phone = qs('#profPhone').value.trim();
        fresh.currentResident.area = qs('#profArea').value;
        window.CNDemo.saveStore(fresh);
        updateHeaderUser(fresh.currentResident);
        qs('#profDisplayName').textContent = fresh.currentResident.fullName;
        qs('#profileAlert').innerHTML = '<div class="alert alert-success">Profile updated in frontend demo.</div>';
        showToast('Profile saved.');
      });
    }

    if (page === 'res-password') {
      qs('#changePassForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const next = qs('#newPass').value;
        const conf = qs('#confPass').value;
        const alertBox = qs('#passAlert');
        if (next.length < 6 || next !== conf) {
          alertBox.innerHTML = '<div class="alert alert-error">New password must be at least 6 characters and match confirmation.</div>';
          return;
        }
        alertBox.innerHTML = '<div class="alert alert-success">Password validated (demo). Configure PHP backend URL to persist.</div>';
        qs('#changePassForm').reset();
        showToast('Password updated (demo).');
      });
    }
  }

  document.addEventListener('DOMContentLoaded', initResident);
})();
