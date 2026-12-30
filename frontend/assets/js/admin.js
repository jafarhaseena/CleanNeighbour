/* =====================================================================
   CleanNeighbour — Administrator Portal Interactions (Vanilla JS)
   Connects all 10 admin pages to the PHP + Supabase REST API when
   window.CNApi.IS_LIVE_API is true; preserves local demo otherwise.
   ===================================================================== */

(function () {
  async function initAdmin() {
    const page = document.body.getAttribute('data-page');
    if (!page || !page.startsWith('adm-')) return;

    const { qs, qsa, escapeHTML, formatDate, formatTime, statusBadge, showToast, openModal, closeModal } = window.CN;
    const api = window.CNApi;
    const isLive = Boolean(api && api.IS_LIVE_API);

    function handleAuthRedirect(err) {
      if (err && (err.status === 401 || err.status === 403)) {
        window.location.href = '../admin-login.html';
        return true;
      }
      return false;
    }

    function renderUnreadAndDropdown(items) {
      const unread = items.filter((n) => !(n.is_read ?? n.read)).length;
      qsa('[data-adm-unread]').forEach((el) => {
        el.textContent = unread;
        el.style.display = unread > 0 ? 'inline-flex' : 'none';
      });
      const ddList = qs('#admNotifDropdownList');
      if (ddList) {
        ddList.innerHTML = items.slice(0, 4).map((n) => {
          const isRead = Boolean(n.is_read ?? n.read);
          return `<a href="notifications.html" class="dropdown-item" style="${isRead ? '' : 'background:#f0fdf4;'}"><strong style="display:block;font-size:0.83rem;">${escapeHTML(n.title)}</strong><span style="font-size:0.78rem;color:#64748b;">${escapeHTML(String(n.message || '').slice(0, 68))}</span></a>`;
        }).join('') || '<div class="dropdown-item">No alerts yet.</div>';
      }
    }

    function drawDonutChart(canvas, counts) {
      if (!canvas || !canvas.getContext) return;
      const ctx = canvas.getContext('2d');
      const total = Math.max(1, counts.pending + counts.progress + counts.resolved);
      const segments = [
        { val: counts.pending, color: '#f59e0b' },
        { val: counts.progress, color: '#2563eb' },
        { val: counts.resolved, color: '#22c55e' }
      ];
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      const r = 68;
      let start = -Math.PI / 2;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      segments.forEach((seg) => {
        if (seg.val <= 0) return;
        const slice = (seg.val / total) * Math.PI * 2;
        ctx.beginPath(); ctx.arc(cx, cy, r, start, start + slice);
        ctx.lineWidth = 22; ctx.strokeStyle = seg.color; ctx.stroke();
        start += slice;
      });
      ctx.fillStyle = '#1e293b'; ctx.font = 'bold 26px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(counts.pending + counts.progress + counts.resolved), cx, cy - 6);
      ctx.fillStyle = '#64748b'; ctx.font = '500 11px "Public Sans", sans-serif';
      ctx.fillText('Total Reports', cx, cy + 16);
    }

    // ---- LIVE PHP API MODE ----
    if (isLive) {
      try {
        if (page === 'adm-dashboard') {
          const data = await api.get('/admin/dashboard.php');
          const st = data.stats;
          renderUnreadAndDropdown(data.recent_notifications || []);
          qs('#admStatResidents').textContent = st.total_residents;
          qs('#admStatSchedules').textContent = st.total_schedules;
          qs('#admStatComplaints').textContent = st.total_complaints;
          qs('#admStatPending').textContent = st.pending_complaints;
          qs('#admStatProgress').textContent = st.progress_complaints;
          qs('#admStatResolved').textContent = st.resolved_complaints;
          qs('#legendPending').textContent = st.pending_complaints;
          qs('#legendProgress').textContent = st.progress_complaints;
          qs('#legendResolved').textContent = st.resolved_complaints;
          drawDonutChart(qs('#complaintChart'), { pending: st.pending_complaints, progress: st.progress_complaints, resolved: st.resolved_complaints });

          qs('#admRecentComplaints').innerHTML = (data.recent_complaints || []).map((c) => `
            <tr><td class="mono">#${escapeHTML(c.complaint_id)}</td><td>${escapeHTML(c.resident_name)}</td><td>${escapeHTML(c.area)}</td><td>${statusBadge(c.status)}</td><td><a href="complaint-details.html?id=${encodeURIComponent(c.complaint_id)}" class="btn btn-outline btn-sm">Review</a></td></tr>
          `).join('') || '<tr><td colspan="5" class="empty-state">No complaints yet.</td></tr>';
          qs('#admUpcomingSchedules').innerHTML = (data.upcoming_schedules || []).map((s) => `
            <tr><td><strong>${escapeHTML(s.area)}</strong></td><td>${escapeHTML(s.waste_type)}</td><td class="mono">${formatDate(s.collection_date)}</td><td class="mono">${formatTime(s.start_time)}</td></tr>
          `).join('') || '<tr><td colspan="4" class="empty-state">No schedules yet.</td></tr>';
          qs('#admDashNotifs').innerHTML = (data.recent_notifications || []).slice(0, 3).map((n) => `
            <li class="notif-row ${n.is_read ? '' : 'unread'}"><div><div class="notif-title">${escapeHTML(n.title)}</div><p class="notif-body">${escapeHTML(n.message)}</p><span class="notif-time">${formatDate(n.created_at)}</span></div></li>
          `).join('') || '<li class="empty-state">No notifications yet.</li>';
        }

        if (page === 'adm-schedules') {
          const search = qs('#admSchSearch'); const areaSel = qs('#admSchArea'); const typeSel = qs('#admSchType');
          const tbody = qs('#admSchedulesBody'); const countEl = qs('#admScheduleCount');
          let deleteTargetId = null;

          const load = async () => {
            const params = new URLSearchParams({ q: search.value.trim(), area: areaSel.value, waste_type: typeSel.value });
            const data = await api.get('/admin/schedules.php?' + params.toString());
            const rows = data.schedules || [];
            countEl.textContent = `${rows.length} schedule(s)`;
            tbody.innerHTML = rows.length
              ? rows.map((r) => `
                  <tr><td class="mono">#${escapeHTML(r.schedule_id)}</td><td><strong>${escapeHTML(r.area)}</strong></td><td>${escapeHTML(r.waste_type)}</td><td>${escapeHTML(r.collection_day)}</td><td class="mono">${formatDate(r.collection_date)}</td><td class="mono">${formatTime(r.start_time)} – ${formatTime(r.end_time)}</td><td><div class="action-group"><a href="edit-schedule.html?id=${encodeURIComponent(r.schedule_id)}" class="btn btn-outline btn-sm">Edit</a><button type="button" class="btn btn-danger btn-sm" data-delete-sch="${escapeHTML(r.schedule_id)}">Delete</button></div></td></tr>
                `).join('')
              : '<tr><td colspan="7" class="empty-state">No schedules found.</td></tr>';
            qsa('[data-delete-sch]', tbody).forEach((btn) => {
              btn.addEventListener('click', () => {
                deleteTargetId = btn.getAttribute('data-delete-sch');
                qs('#deleteSchIdText').textContent = '#' + deleteTargetId;
                openModal('deleteScheduleModal');
              });
            });
          };
          qs('#confirmDeleteSchBtn').addEventListener('click', async () => {
            if (!deleteTargetId) return;
            await api.del('/admin/schedules.php?id=' + encodeURIComponent(deleteTargetId));
            closeModal('deleteScheduleModal');
            showToast('Schedule deleted successfully.');
            deleteTargetId = null;
            load();
          });
          [search, areaSel, typeSel].forEach((el) => { el.addEventListener('input', load); el.addEventListener('change', load); });
          await load();
        }

        if (page === 'adm-add-schedule') {
          const defaultDate = window.CNDemo.addDaysISO(2);
          qs('#sDate').value = defaultDate;
          qs('#sDay').value = window.CNDemo.weekdayFromISO(defaultDate);
          qs('#addScheduleForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const alertBox = qs('#addSchAlert');
            try {
              const res = await api.post('/admin/schedules.php', {
                area: qs('#sArea').value,
                waste_type: qs('#sType').value,
                collection_day: qs('#sDay').value,
                collection_date: qs('#sDate').value,
                start_time: qs('#sStart').value,
                end_time: qs('#sEnd').value,
                description: qs('#sNotes').value.trim()
              });
              alertBox.innerHTML = `<div class="alert alert-success">${escapeHTML(res.message)}</div>`;
              showToast(res.message);
              setTimeout(() => { window.location.href = 'schedules.html'; }, 800);
            } catch (err) {
              alertBox.innerHTML = `<div class="alert alert-error">${escapeHTML(err.message)}</div>`;
            }
          });
        }

        if (page === 'adm-edit-schedule') {
          const id = new URLSearchParams(window.location.search).get('id');
          const data = await api.get('/admin/schedules.php');
          const target = (data.schedules || []).find((x) => String(x.schedule_id) === String(id));
          if (target) {
            qs('#editSchHeading').textContent = `Edit Schedule #${target.schedule_id}`;
            qs('#eArea').value = target.area; qs('#eType').value = target.waste_type;
            qs('#eDay').value = target.collection_day; qs('#eDate').value = target.collection_date;
            qs('#eStart').value = String(target.start_time).slice(0, 5);
            qs('#eEnd').value = String(target.end_time).slice(0, 5);
            qs('#eNotes').value = target.description || '';
          }
          qs('#editScheduleForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            if (!target) return;
            const alertBox = qs('#editSchAlert');
            try {
              const res = await api.put('/admin/schedules.php', {
                schedule_id: Number(target.schedule_id),
                area: qs('#eArea').value,
                waste_type: qs('#eType').value,
                collection_day: qs('#eDay').value,
                collection_date: qs('#eDate').value,
                start_time: qs('#eStart').value,
                end_time: qs('#eEnd').value,
                description: qs('#eNotes').value.trim()
              });
              alertBox.innerHTML = `<div class="alert alert-success">${escapeHTML(res.message)}</div>`;
              showToast(res.message);
              setTimeout(() => { window.location.href = 'schedules.html'; }, 800);
            } catch (err) {
              alertBox.innerHTML = `<div class="alert alert-error">${escapeHTML(err.message)}</div>`;
            }
          });
        }

        if (page === 'adm-complaints') {
          const search = qs('#admCmpSearch'); const statusSel = qs('#admCmpStatus'); const tbody = qs('#admComplaintsBody');
          const load = async () => {
            const params = new URLSearchParams({ q: search.value.trim(), status: statusSel.value });
            const data = await api.get('/admin/complaints.php?' + params.toString());
            const rows = data.complaints || [];
            tbody.innerHTML = rows.length
              ? rows.map((c) => `<tr><td class="mono"><strong>#${escapeHTML(c.complaint_id)}</strong></td><td><strong>${escapeHTML(c.resident_name)}</strong><div style="font-size:0.78rem;color:#64748b;">${escapeHTML(c.resident_email)}</div></td><td>${escapeHTML(c.area)}</td><td style="max-width:260px;"><strong>${escapeHTML(c.subject)}</strong></td><td class="mono">${formatDate(c.created_at)}</td><td>${statusBadge(c.status)}</td><td><a href="complaint-details.html?id=${encodeURIComponent(c.complaint_id)}" class="btn btn-primary btn-sm">Manage</a></td></tr>`).join('')
              : '<tr><td colspan="7" class="empty-state">No complaints found.</td></tr>';
          };
          search.addEventListener('input', load);
          statusSel.addEventListener('change', load);
          await load();
        }

        if (page === 'adm-complaint-details') {
          const id = new URLSearchParams(window.location.search).get('id');
          const render = async () => {
            const data = await api.get('/admin/complaint-details.php?id=' + encodeURIComponent(id || '0'));
            const item = data.complaint;
            qs('#admDetTitle').textContent = `Complaint #${item.complaint_id}`;
            qs('#admDetBadge').innerHTML = statusBadge(item.status);
            qs('#adId').textContent = '#' + item.complaint_id; qs('#adResident').textContent = item.resident_name;
            qs('#adEmail').textContent = item.resident_email; qs('#adArea').textContent = item.area;
            qs('#adType').textContent = item.waste_type; qs('#adDate').textContent = formatDate(item.created_at);
            qs('#adSubject').textContent = item.subject; qs('#adDesc').textContent = item.description;
            qs('#updStatus').value = item.status; qs('#updNote').value = item.admin_comment || '';
            qs('#admTimeline').innerHTML = (data.history || []).map((h) => `<li class="timeline-item"><span class="timeline-dot ${h.new_status === 'Pending' ? 'pending' : h.new_status === 'In Progress' ? 'progress' : ''}"></span><strong style="display:block;font-size:0.9rem;">${escapeHTML(h.new_status)}</strong><p style="margin:2px 0;font-size:0.85rem;">${escapeHTML(h.admin_comment || '')}</p><span class="mono" style="font-size:0.75rem;color:#64748b;">${formatDate(h.created_at)}</span></li>`).join('');
          };
          await render();
          qs('#updateComplaintForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            try {
              const res = await api.patch('/admin/complaint-details.php', {
                complaint_id: Number(id),
                status: qs('#updStatus').value,
                admin_comment: qs('#updNote').value.trim()
              });
              qs('#updAlert').innerHTML = `<div class="alert alert-success">${escapeHTML(res.message)}</div>`;
              showToast(res.message);
              await render();
            } catch (err) {
              qs('#updAlert').innerHTML = `<div class="alert alert-error">${escapeHTML(err.message)}</div>`;
            }
          });
        }

        if (page === 'adm-residents') {
          const search = qs('#resDirSearch'); const tbody = qs('#residentsBody');
          const load = async () => {
            const data = await api.get('/admin/residents.php?q=' + encodeURIComponent(search.value.trim()));
            const rows = data.residents || [];
            qs('#totalResidentsCount').textContent = data.total;
            tbody.innerHTML = rows.length
              ? rows.map((r) => `<tr><td class="mono">#${escapeHTML(r.user_id)}</td><td><strong>${escapeHTML(r.full_name)}</strong></td><td>${escapeHTML(r.email)}</td><td>${escapeHTML(r.area || '-')}</td><td class="mono">${formatDate(r.created_at)}</td><td>${statusBadge(r.account_status)}</td><td><button type="button" class="btn btn-outline btn-sm" data-view-res="${escapeHTML(r.user_id)}">View Details</button></td></tr>`).join('')
              : '<tr><td colspan="7" class="empty-state">No residents found.</td></tr>';
            qsa('[data-view-res]', tbody).forEach((btn) => {
              btn.addEventListener('click', () => {
                const r = rows.find((x) => String(x.user_id) === btn.getAttribute('data-view-res'));
                if (!r) return;
                qs('#resModalBody').innerHTML = `<div class="detail-grid"><div class="detail-item"><span>Resident ID</span><strong class="mono">#${escapeHTML(r.user_id)}</strong></div><div class="detail-item"><span>Status</span><strong>${escapeHTML(r.account_status)}</strong></div><div class="detail-item"><span>Full Name</span><strong>${escapeHTML(r.full_name)}</strong></div><div class="detail-item"><span>Email</span><strong>${escapeHTML(r.email)}</strong></div><div class="detail-item"><span>Area</span><strong>${escapeHTML(r.area || '-')}</strong></div><div class="detail-item"><span>Complaints Filed</span><strong class="mono">${escapeHTML(r.complaint_count)}</strong></div></div>`;
                openModal('residentDetailModal');
              });
            });
          };
          search.addEventListener('input', load);
          await load();
        }

        if (page === 'adm-notifications') {
          const listEl = qs('#admNotificationsList'); const countEl = qs('#admNotifUnreadLabel');
          const load = async () => {
            const data = await api.get('/admin/notifications.php');
            const rows = data.notifications || [];
            renderUnreadAndDropdown(rows);
            countEl.textContent = `${data.unread_count} unread notification(s)`;
            listEl.innerHTML = rows.length
              ? rows.map((n) => `<li class="notif-row ${n.is_read ? '' : 'unread'}"><div><div class="notif-title">${escapeHTML(n.title)}</div><p class="notif-body">${escapeHTML(n.message)}</p><span class="notif-time">${formatDate(n.created_at)}</span></div>${n.is_read ? '' : `<button type="button" class="btn btn-outline btn-sm" data-adm-read="${escapeHTML(n.notification_id)}">Mark as Read</button>`}</li>`).join('')
              : '<li class="empty-state">No alerts yet.</li>';
            qsa('[data-adm-read]', listEl).forEach((btn) => {
              btn.addEventListener('click', async () => {
                await api.patch('/admin/notifications.php', { action: 'mark_read', notification_id: Number(btn.getAttribute('data-adm-read')) });
                showToast('Notification marked as read.'); load();
              });
            });
          };
          qs('#markAllAdmRead').addEventListener('click', async () => {
            await api.patch('/admin/notifications.php', { action: 'mark_all' });
            showToast('All alerts marked as read.'); load();
          });
          await load();
        }

        if (page === 'adm-profile') {
          const data = await api.get('/admin/profile.php');
          const p = data.profile;
          qs('#admProfName').value = p.full_name; qs('#admProfEmail').value = p.email;
          qs('#admProfPhone').value = p.phone || ''; qs('#admProfDept').value = 'Vavuniya Municipal Waste Unit';
          qs('#admProfForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            try {
              const res = await api.put('/admin/profile.php', { full_name: qs('#admProfName').value.trim(), phone: qs('#admProfPhone').value.trim() });
              qs('#admProfAlert').innerHTML = `<div class="alert alert-success">${escapeHTML(res.message)}</div>`;
              showToast(res.message);
            } catch (err) {
              qs('#admProfAlert').innerHTML = `<div class="alert alert-error">${escapeHTML(err.message)}</div>`;
            }
          });
        }

        if (page === 'adm-password') {
          qs('#admChangePassForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            try {
              const res = await api.post('/admin/change-password.php', {
                current_password: qs('#admCurPass').value,
                new_password: qs('#admNewPass').value,
                confirm_password: qs('#admConfPass').value
              });
              qs('#admPassAlert').innerHTML = `<div class="alert alert-success">${escapeHTML(res.message)}</div>`;
              qs('#admChangePassForm').reset();
              showToast(res.message);
            } catch (err) {
              qs('#admPassAlert').innerHTML = `<div class="alert alert-error">${escapeHTML(err.message)}</div>`;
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
    renderUnreadAndDropdown(store.adminNotifications);

    if (page === 'adm-dashboard') {
      const pending = store.complaints.filter((c) => c.status === 'Pending').length;
      const progress = store.complaints.filter((c) => c.status === 'In Progress').length;
      const resolved = store.complaints.filter((c) => c.status === 'Resolved').length;
      qs('#admStatResidents').textContent = store.residents.length;
      qs('#admStatSchedules').textContent = store.schedules.length;
      qs('#admStatComplaints').textContent = store.complaints.length;
      qs('#admStatPending').textContent = pending;
      qs('#admStatProgress').textContent = progress;
      qs('#admStatResolved').textContent = resolved;
      qs('#legendPending').textContent = pending; qs('#legendProgress').textContent = progress; qs('#legendResolved').textContent = resolved;
      drawDonutChart(qs('#complaintChart'), { pending, progress, resolved });
      qs('#admRecentComplaints').innerHTML = store.complaints.slice(0, 5).map((c) => `<tr><td class="mono">${escapeHTML(c.id)}</td><td>${escapeHTML(c.residentName)}</td><td>${escapeHTML(c.area)}</td><td>${statusBadge(c.status)}</td><td><a href="complaint-details.html?id=${encodeURIComponent(c.id)}" class="btn btn-outline btn-sm">Review</a></td></tr>`).join('');
      qs('#admUpcomingSchedules').innerHTML = [...store.schedules].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5).map((s) => `<tr><td><strong>${escapeHTML(s.area)}</strong></td><td>${escapeHTML(s.wasteType)}</td><td class="mono">${formatDate(s.date)}</td><td class="mono">${formatTime(s.startTime)}</td></tr>`).join('');
      qs('#admDashNotifs').innerHTML = store.adminNotifications.slice(0, 3).map((n) => `<li class="notif-row ${n.read ? '' : 'unread'}"><div><div class="notif-title">${escapeHTML(n.title)}</div><p class="notif-body">${escapeHTML(n.message)}</p><span class="notif-time">${formatDate(n.date)}</span></div></li>`).join('');
    }

    if (page === 'adm-schedules') {
      const search = qs('#admSchSearch'); const areaSel = qs('#admSchArea'); const typeSel = qs('#admSchType');
      const tbody = qs('#admSchedulesBody'); const countEl = qs('#admScheduleCount'); let deleteTargetId = null;
      const render = () => {
        const s = window.CNDemo.getStore();
        const q = (search.value || '').toLowerCase();
        const rows = s.schedules.filter((r) => (!q || `${r.id} ${r.area} ${r.wasteType}`.toLowerCase().includes(q)) && (!areaSel.value || r.area === areaSel.value) && (!typeSel.value || r.wasteType === typeSel.value)).sort((x, y) => x.date.localeCompare(y.date));
        countEl.textContent = `${rows.length} schedule(s)`;
        tbody.innerHTML = rows.map((r) => `<tr><td class="mono">${escapeHTML(r.id)}</td><td><strong>${escapeHTML(r.area)}</strong></td><td>${escapeHTML(r.wasteType)}</td><td>${escapeHTML(r.day)}</td><td class="mono">${formatDate(r.date)}</td><td class="mono">${formatTime(r.startTime)} – ${formatTime(r.endTime)}</td><td><div class="action-group"><a href="edit-schedule.html?id=${encodeURIComponent(r.id)}" class="btn btn-outline btn-sm">Edit</a><button type="button" class="btn btn-danger btn-sm" data-delete-sch="${escapeHTML(r.id)}">Delete</button></div></td></tr>`).join('');
        qsa('[data-delete-sch]', tbody).forEach((btn) => btn.addEventListener('click', () => { deleteTargetId = btn.getAttribute('data-delete-sch'); qs('#deleteSchIdText').textContent = deleteTargetId; openModal('deleteScheduleModal'); }));
      };
      qs('#confirmDeleteSchBtn').addEventListener('click', () => {
        const fresh = window.CNDemo.getStore();
        fresh.schedules = fresh.schedules.filter((x) => x.id !== deleteTargetId);
        window.CNDemo.saveStore(fresh); closeModal('deleteScheduleModal'); showToast('Schedule deleted (demo).'); render();
      });
      [search, areaSel, typeSel].forEach((el) => { el.addEventListener('input', render); el.addEventListener('change', render); });
      render();
    }

    function validateDemoSchedule(data, excludeId) {
      const errs = [];
      if (!data.date) errs.push('Collection date is required.');
      else if (data.day !== window.CNDemo.weekdayFromISO(data.date)) errs.push(`Day mismatch: ${formatDate(data.date)} falls on ${window.CNDemo.weekdayFromISO(data.date)}.`);
      if (data.endTime <= data.startTime) errs.push('End time must be later than start time.');
      if (window.CNDemo.getStore().schedules.some((x) => x.id !== excludeId && x.area === data.area && x.wasteType === data.wasteType && x.date === data.date)) errs.push('Duplicate schedule blocked.');
      return errs;
    }

    if (page === 'adm-add-schedule') {
      const defaultDate = window.CNDemo.addDaysISO(2);
      qs('#sDate').value = defaultDate; qs('#sDay').value = window.CNDemo.weekdayFromISO(defaultDate);
      qs('#addScheduleForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const data = { area: qs('#sArea').value, wasteType: qs('#sType').value, day: qs('#sDay').value, date: qs('#sDate').value, startTime: qs('#sStart').value, endTime: qs('#sEnd').value, notes: qs('#sNotes').value.trim() };
        const errs = validateDemoSchedule(data, null);
        if (errs.length) { qs('#addSchAlert').innerHTML = `<div class="alert alert-error">${errs.map(escapeHTML).join('<br>')}</div>`; return; }
        const fresh = window.CNDemo.getStore();
        fresh.schedules.push({ id: 'SCH-' + String(fresh.schedules.length + 10).padStart(3, '0'), ...data });
        window.CNDemo.saveStore(fresh); showToast('Schedule added (demo).');
        setTimeout(() => { window.location.href = 'schedules.html'; }, 700);
      });
    }

    if (page === 'adm-edit-schedule') {
      const id = new URLSearchParams(window.location.search).get('id');
      const target = store.schedules.find((x) => x.id === id) || store.schedules[0];
      if (target) { qs('#editSchHeading').textContent = `Edit Schedule ${target.id}`; qs('#eArea').value = target.area; qs('#eType').value = target.wasteType; qs('#eDay').value = target.day; qs('#eDate').value = target.date; qs('#eStart').value = target.startTime; qs('#eEnd').value = target.endTime; qs('#eNotes').value = target.notes; }
      qs('#editScheduleForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const data = { area: qs('#eArea').value, wasteType: qs('#eType').value, day: qs('#eDay').value, date: qs('#eDate').value, startTime: qs('#eStart').value, endTime: qs('#eEnd').value, notes: qs('#eNotes').value.trim() };
        const errs = validateDemoSchedule(data, target.id);
        if (errs.length) { qs('#editSchAlert').innerHTML = `<div class="alert alert-error">${errs.map(escapeHTML).join('<br>')}</div>`; return; }
        const fresh = window.CNDemo.getStore();
        const idx = fresh.schedules.findIndex((x) => x.id === target.id);
        if (idx >= 0) fresh.schedules[idx] = { id: target.id, ...data };
        window.CNDemo.saveStore(fresh); showToast('Schedule updated (demo).');
        setTimeout(() => { window.location.href = 'schedules.html'; }, 700);
      });
    }

    if (page === 'adm-complaints') {
      const search = qs('#admCmpSearch'); const statusSel = qs('#admCmpStatus'); const tbody = qs('#admComplaintsBody');
      const render = () => {
        const q = (search.value || '').toLowerCase();
        const rows = window.CNDemo.getStore().complaints.filter((c) => (!q || `${c.id} ${c.residentName} ${c.area}`.toLowerCase().includes(q)) && (!statusSel.value || c.status === statusSel.value));
        tbody.innerHTML = rows.map((c) => `<tr><td class="mono"><strong>${escapeHTML(c.id)}</strong></td><td><strong>${escapeHTML(c.residentName)}</strong><div style="font-size:0.78rem;color:#64748b;">${escapeHTML(c.residentEmail)}</div></td><td>${escapeHTML(c.area)}</td><td style="max-width:260px;"><strong>${escapeHTML(c.subject)}</strong></td><td class="mono">${formatDate(c.submittedAt)}</td><td>${statusBadge(c.status)}</td><td><a href="complaint-details.html?id=${encodeURIComponent(c.id)}" class="btn btn-primary btn-sm">Manage</a></td></tr>`).join('');
      };
      search.addEventListener('input', render); statusSel.addEventListener('change', render); render();
    }

    if (page === 'adm-complaint-details') {
      const id = new URLSearchParams(window.location.search).get('id');
      const cmp = store.complaints.find((c) => c.id === id) || store.complaints[0];
      const render = (item) => {
        qs('#admDetTitle').textContent = `Complaint ${item.id}`; qs('#admDetBadge').innerHTML = statusBadge(item.status);
        qs('#adId').textContent = item.id; qs('#adResident').textContent = item.residentName; qs('#adEmail').textContent = item.residentEmail;
        qs('#adArea').textContent = item.area; qs('#adType').textContent = item.wasteType; qs('#adDate').textContent = formatDate(item.submittedAt);
        qs('#adSubject').textContent = item.subject; qs('#adDesc').textContent = item.description;
        qs('#updStatus').value = item.status; qs('#updNote').value = item.adminNote || '';
        qs('#admTimeline').innerHTML = (item.history || []).map((h) => `<li class="timeline-item"><span class="timeline-dot ${h.status === 'Pending' ? 'pending' : h.status === 'In Progress' ? 'progress' : ''}"></span><strong style="display:block;font-size:0.9rem;">${escapeHTML(h.status)}</strong><p style="margin:2px 0;font-size:0.85rem;">${escapeHTML(h.note)}</p><span class="mono" style="font-size:0.75rem;color:#64748b;">${formatDate(h.date)}</span></li>`).join('');
      };
      render(cmp);
      qs('#updateComplaintForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const fresh = window.CNDemo.getStore();
        const target = fresh.complaints.find((c) => c.id === cmp.id);
        target.status = qs('#updStatus').value;
        target.adminNote = qs('#updNote').value.trim();
        target.history.push({ status: target.status, date: window.CNDemo.addDaysISO(0), note: target.adminNote || `Updated to ${target.status}.` });
        fresh.residentNotifications.unshift({ id: 'N-RES-' + Date.now(), type: 'status', title: `Complaint ${target.id} Updated to ${target.status}`, message: target.adminNote, date: window.CNDemo.addDaysISO(0), read: false });
        window.CNDemo.saveStore(fresh); render(target);
        qs('#updAlert').innerHTML = '<div class="alert alert-success">Status updated &amp; resident notified (demo).</div>';
        showToast(`Status set to ${target.status}.`);
      });
    }

    if (page === 'adm-residents') {
      const search = qs('#resDirSearch'); const tbody = qs('#residentsBody');
      qs('#totalResidentsCount').textContent = store.residents.length;
      const render = () => {
        const q = (search.value || '').toLowerCase();
        const rows = store.residents.filter((r) => !q || `${r.fullName} ${r.email} ${r.area}`.toLowerCase().includes(q));
        tbody.innerHTML = rows.map((r) => `<tr><td class="mono">${escapeHTML(r.id)}</td><td><strong>${escapeHTML(r.fullName)}</strong></td><td>${escapeHTML(r.email)}</td><td>${escapeHTML(r.area)}</td><td class="mono">${formatDate(r.registeredAt)}</td><td>${statusBadge(r.status)}</td><td><button type="button" class="btn btn-outline btn-sm" data-view-res="${escapeHTML(r.id)}">View Details</button></td></tr>`).join('');
        qsa('[data-view-res]', tbody).forEach((btn) => btn.addEventListener('click', () => {
          const r = store.residents.find((x) => x.id === btn.getAttribute('data-view-res'));
          qs('#resModalBody').innerHTML = `<div class="detail-grid"><div class="detail-item"><span>ID</span><strong class="mono">${escapeHTML(r.id)}</strong></div><div class="detail-item"><span>Status</span><strong>${escapeHTML(r.status)}</strong></div><div class="detail-item"><span>Name</span><strong>${escapeHTML(r.fullName)}</strong></div><div class="detail-item"><span>Email</span><strong>${escapeHTML(r.email)}</strong></div><div class="detail-item"><span>Area</span><strong>${escapeHTML(r.area)}</strong></div><div class="detail-item"><span>Registered</span><strong class="mono">${formatDate(r.registeredAt)}</strong></div></div>`;
          openModal('residentDetailModal');
        }));
      };
      search.addEventListener('input', render); render();
    }

    if (page === 'adm-notifications') {
      const listEl = qs('#admNotificationsList'); const countEl = qs('#admNotifUnreadLabel');
      const render = () => {
        const s = window.CNDemo.getStore();
        renderUnreadAndDropdown(s.adminNotifications);
        countEl.textContent = `${s.adminNotifications.filter((n) => !n.read).length} unread notification(s)`;
        listEl.innerHTML = s.adminNotifications.map((n) => `<li class="notif-row ${n.read ? '' : 'unread'}"><div><div class="notif-title">${escapeHTML(n.title)}</div><p class="notif-body">${escapeHTML(n.message)}</p><span class="notif-time">${escapeHTML(n.type.toUpperCase())} · ${formatDate(n.date)}</span></div>${n.read ? '' : `<button type="button" class="btn btn-outline btn-sm" data-adm-read="${escapeHTML(n.id)}">Mark as Read</button>`}</li>`).join('');
        qsa('[data-adm-read]', listEl).forEach((btn) => btn.addEventListener('click', () => {
          const fresh = window.CNDemo.getStore();
          const item = fresh.adminNotifications.find((x) => x.id === btn.getAttribute('data-adm-read'));
          if (item) item.read = true;
          window.CNDemo.saveStore(fresh); render(); showToast('Marked as read.');
        }));
      };
      qs('#markAllAdmRead').addEventListener('click', () => {
        const fresh = window.CNDemo.getStore();
        fresh.adminNotifications.forEach((x) => { x.read = true; });
        window.CNDemo.saveStore(fresh); render(); showToast('All alerts marked as read.');
      });
      render();
    }

    if (page === 'adm-profile') {
      const a = store.currentAdmin;
      qs('#admProfName').value = a.fullName; qs('#admProfEmail').value = a.email; qs('#admProfPhone').value = a.phone; qs('#admProfDept').value = a.department;
      qs('#admProfForm').addEventListener('submit', (e) => { e.preventDefault(); qs('#admProfAlert').innerHTML = '<div class="alert alert-success">Profile updated (demo).</div>'; showToast('Saved.'); });
    }

    if (page === 'adm-password') {
      qs('#admChangePassForm').addEventListener('submit', (e) => {
        e.preventDefault();
        if (qs('#admNewPass').value.length < 6 || qs('#admNewPass').value !== qs('#admConfPass').value) {
          qs('#admPassAlert').innerHTML = '<div class="alert alert-error">New password must be at least 6 characters and match confirmation.</div>';
          return;
        }
        qs('#admPassAlert').innerHTML = '<div class="alert alert-success">Password validated (demo).</div>';
        qs('#admChangePassForm').reset();
      });
    }
  }

  document.addEventListener('DOMContentLoaded', initAdmin);
})();
