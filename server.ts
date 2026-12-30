import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { eq } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import { users } from './src/db/schema.ts';
import { requireAuth, requireRole, type AuthRequest } from './src/middleware/auth.ts';
import {
  CN_AREAS,
  CN_DAYS,
  CN_STATUSES,
  CN_WASTE_TYPES,
  addDaysISO,
  createComplaintWithNotifications,
  createScheduleRow,
  deleteScheduleRow,
  generateCollectionReminders,
  getAdminStatsAndLists,
  getComplaintDetail,
  getDuplicateSchedule,
  isValidDateISO,
  isValidTime,
  listAllComplaintsForAdmin,
  listResidentComplaints,
  listResidentsForAdmin,
  listSchedulesFiltered,
  listUserNotifications,
  markNotificationRead,
  serializeUser,
  todayISO,
  updateComplaintStatusWithAudit,
  updateScheduleRow,
  weekdayFromISO,
} from './src/db/queries.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env['PORT'] ?? 3000);
const isProduction = process.env['NODE_ENV'] === 'production';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

function sendServerError(res: Response, label: string, error: unknown): void {
  console.error(`[API Error] ${label}:`, error);
  const message = error instanceof Error ? error.message : 'Server error. Please try again later.';
  res.status(500).json({ ok: false, error: message });
}

// ---------- PUBLIC & AUTH ROUTES ----------

app.get('/api/public/schedules.php', async (req: Request, res: Response) => {
  try {
    const schedules = await listSchedulesFiltered({
      q: String(req.query.q ?? '').trim(),
      area: String(req.query.area ?? '').trim(),
      wasteType: String(req.query.waste_type ?? '').trim(),
      upcomingOnly: true,
    });
    res.json({ ok: true, schedules });
  } catch (error) {
    sendServerError(res, 'public schedules', error);
  }
});

app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const u = req.dbUser!;
    if (u.role === 'resident') {
      await generateCollectionReminders(u.id);
    }
    res.json({ ok: true, user: serializeUser(u) });
  } catch (error) {
    sendServerError(res, 'auth/me', error);
  }
});

// Profile compatibility endpoint for Google Sign-In flow (no password stored)
app.post('/api/auth/sync-profile', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const fullName = String(req.body?.full_name ?? '').trim();
    const area = String(req.body?.area ?? '').trim();
    const updates: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
    if (fullName.length >= 2) updates.fullName = fullName.slice(0, 120);
    if ((CN_AREAS as readonly string[]).includes(area)) updates.area = area;

    const [updated] = await db
      .update(users)
      .set(updates)
      .where(eq(users.id, req.dbUser!.id))
      .returning();

    if (updated.role === 'resident') {
      await generateCollectionReminders(updated.id);
    }
    res.json({ ok: true, user: serializeUser(updated) });
  } catch (error) {
    sendServerError(res, 'auth/sync-profile', error);
  }
});

// ---------- RESIDENT ROUTES ----------

app.get(
  '/api/resident/dashboard.php',
  requireAuth,
  requireRole('resident'),
  async (req: AuthRequest, res: Response) => {
    try {
      const u = req.dbUser!;
      await generateCollectionReminders(u.id);
      const upcoming = await listSchedulesFiltered({ upcomingOnly: true });
      const cmp = await listResidentComplaints(u.id);
      const notif = await listUserNotifications(u.id);

      const nextCollection =
        upcoming.find((s) => s.area === u.area) ?? upcoming[0] ?? null;

      res.json({
        ok: true,
        user: serializeUser(u),
        stats: {
          total_complaints: cmp.stats.total,
          pending_complaints: cmp.stats.pending,
          resolved_complaints: cmp.stats.resolved,
          upcoming_collections: upcoming.length,
        },
        next_collection: nextCollection,
        upcoming_schedules: upcoming.slice(0, 5),
        recent_complaints: cmp.complaints.slice(0, 4),
        recent_notifications: notif.notifications.slice(0, 6),
      });
    } catch (error) {
      sendServerError(res, 'resident dashboard', error);
    }
  },
);

app.get(
  '/api/resident/schedules.php',
  requireAuth,
  requireRole('resident'),
  async (req: AuthRequest, res: Response) => {
    try {
      const schedules = await listSchedulesFiltered({
        q: String(req.query.q ?? '').trim(),
        area: String(req.query.area ?? '').trim(),
        wasteType: String(req.query.waste_type ?? '').trim(),
        collectionDay: String(req.query.collection_day ?? '').trim(),
        upcomingOnly: true,
      });
      res.json({ ok: true, schedules });
    } catch (error) {
      sendServerError(res, 'resident schedules', error);
    }
  },
);

app.get(
  '/api/resident/reminders.php',
  requireAuth,
  requireRole('resident'),
  async (req: AuthRequest, res: Response) => {
    try {
      const u = req.dbUser!;
      await generateCollectionReminders(u.id);
      const start = todayISO();
      const maxDate = addDaysISO(7);
      const upcoming = await listSchedulesFiltered({ upcomingOnly: true });
      const todayMs = Date.parse(`${start}T00:00:00Z`);

      const reminders = upcoming
        .filter((s) => s.collection_date >= start && s.collection_date <= maxDate)
        .map((s) => {
          const daysRemaining = Math.round(
            (Date.parse(`${s.collection_date}T00:00:00Z`) - todayMs) / 86400000,
          );
          return {
            ...s,
            days_remaining: daysRemaining,
            reminder_window: daysRemaining <= 1 ? '24-Hour Reminder' : '7-Day Reminder',
          };
        });

      res.json({ ok: true, reminders });
    } catch (error) {
      sendServerError(res, 'resident reminders', error);
    }
  },
);

app.get(
  '/api/resident/complaints.php',
  requireAuth,
  requireRole('resident'),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await listResidentComplaints(
        req.dbUser!.id,
        String(req.query.q ?? '').trim(),
        String(req.query.status ?? '').trim(),
      );
      res.json({ ok: true, ...data });
    } catch (error) {
      sendServerError(res, 'resident complaints list', error);
    }
  },
);

app.post(
  '/api/resident/complaints.php',
  requireAuth,
  requireRole('resident'),
  async (req: AuthRequest, res: Response) => {
    try {
      const area = String(req.body?.area ?? '').trim();
      const wasteType = String(req.body?.waste_type ?? '').trim();
      const expectedDate = String(req.body?.expected_collection_date ?? '').trim();
      const subject = String(req.body?.subject ?? '').trim();
      const description = String(req.body?.description ?? '').trim();

      const errors: string[] = [];
      if (!(CN_AREAS as readonly string[]).includes(area)) errors.push('Select a valid collection area.');
      if (!(CN_WASTE_TYPES as readonly string[]).includes(wasteType)) errors.push('Select a valid waste type.');
      if (expectedDate && !isValidDateISO(expectedDate)) errors.push('Expected collection date must be YYYY-MM-DD.');
      if (subject.length < 4) errors.push('Complaint subject must be at least 4 characters.');
      if (description.length < 12) errors.push('Description must be at least 12 characters.');
      if (errors.length) {
        res.status(422).json({ ok: false, error: errors.join(' '), errors });
        return;
      }

      const created = await createComplaintWithNotifications({
        userId: req.dbUser!.id,
        residentName: req.dbUser!.fullName,
        area,
        wasteType,
        expectedCollectionDate: expectedDate || null,
        subject,
        description,
      });

      res.status(201).json({
        ok: true,
        message: `Complaint #${created.complaint_id} submitted successfully.`,
        complaint: created,
      });
    } catch (error) {
      sendServerError(res, 'resident complaint submit', error);
    }
  },
);

app.get(
  '/api/resident/complaint-details.php',
  requireAuth,
  requireRole('resident'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.query.id ?? 0);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ ok: false, error: 'Valid complaint ID is required.' });
        return;
      }
      const detail = await getComplaintDetail(id, req.dbUser!.id);
      if (!detail) {
        res.status(404).json({ ok: false, error: 'Complaint not found.' });
        return;
      }
      res.json({ ok: true, ...detail });
    } catch (error) {
      sendServerError(res, 'resident complaint detail', error);
    }
  },
);

app.get(
  '/api/resident/notifications.php',
  requireAuth,
  requireRole('resident'),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await listUserNotifications(req.dbUser!.id);
      res.json({ ok: true, ...data });
    } catch (error) {
      sendServerError(res, 'resident notifications', error);
    }
  },
);

const handleResidentNotifRead = async (req: AuthRequest, res: Response) => {
  try {
    const action = String(req.body?.action ?? '');
    if (action === 'mark_all') {
      await markNotificationRead(req.dbUser!.id);
    } else {
      const nid = Number(req.body?.notification_id ?? 0);
      if (!Number.isInteger(nid) || nid <= 0) {
        res.status(400).json({ ok: false, error: 'Valid notification_id is required.' });
        return;
      }
      await markNotificationRead(req.dbUser!.id, nid);
    }
    res.json({ ok: true, message: 'Notifications updated.' });
  } catch (error) {
    sendServerError(res, 'resident notifications read', error);
  }
};
app.post('/api/resident/notifications.php', requireAuth, requireRole('resident'), handleResidentNotifRead);
app.patch('/api/resident/notifications.php', requireAuth, requireRole('resident'), handleResidentNotifRead);

app.get(
  '/api/resident/profile.php',
  requireAuth,
  requireRole('resident'),
  (req: AuthRequest, res: Response) => {
    res.json({ ok: true, profile: serializeUser(req.dbUser!) });
  },
);

const handleResidentProfileUpdate = async (req: AuthRequest, res: Response) => {
  try {
    const fullName = String(req.body?.full_name ?? '').trim();
    const phone = String(req.body?.phone ?? '').trim();
    const area = String(req.body?.area ?? '').trim();
    if (fullName.length < 2) {
      res.status(422).json({ ok: false, error: 'Full name must be at least 2 characters.' });
      return;
    }
    if (!(CN_AREAS as readonly string[]).includes(area)) {
      res.status(422).json({ ok: false, error: 'Please select a valid collection area.' });
      return;
    }
    const [updated] = await db
      .update(users)
      .set({ fullName: fullName.slice(0, 120), phone: phone || null, area, updatedAt: new Date() })
      .where(eq(users.id, req.dbUser!.id))
      .returning();
    res.json({ ok: true, message: 'Profile updated successfully.', profile: serializeUser(updated) });
  } catch (error) {
    sendServerError(res, 'resident profile update', error);
  }
};
app.put('/api/resident/profile.php', requireAuth, requireRole('resident'), handleResidentProfileUpdate);
app.patch('/api/resident/profile.php', requireAuth, requireRole('resident'), handleResidentProfileUpdate);

app.post('/api/resident/change-password.php', requireAuth, requireRole('resident'), (_req, res) => {
  res.status(400).json({
    ok: false,
    error: 'Passwords are managed by Google Sign-In for this account.',
  });
});

// ---------- ADMIN ROUTES ----------

app.get(
  '/api/admin/dashboard.php',
  requireAuth,
  requireRole('admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const overview = await getAdminStatsAndLists();
      const notif = await listUserNotifications(req.dbUser!.id);
      res.json({
        ok: true,
        ...overview,
        recent_notifications: notif.notifications.slice(0, 6),
      });
    } catch (error) {
      sendServerError(res, 'admin dashboard', error);
    }
  },
);

app.get(
  '/api/admin/schedules.php',
  requireAuth,
  requireRole('admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const schedules = await listSchedulesFiltered({
        q: String(req.query.q ?? '').trim(),
        area: String(req.query.area ?? '').trim(),
        wasteType: String(req.query.waste_type ?? '').trim(),
      });
      res.json({ ok: true, schedules });
    } catch (error) {
      sendServerError(res, 'admin schedules list', error);
    }
  },
);

function validateSchedulePayload(body: Record<string, unknown>) {
  const area = String(body?.area ?? '').trim();
  const wasteType = String(body?.waste_type ?? '').trim();
  const collectionDay = String(body?.collection_day ?? '').trim();
  const collectionDate = String(body?.collection_date ?? '').trim();
  const startTime = String(body?.start_time ?? '').trim().slice(0, 5);
  const endTime = String(body?.end_time ?? '').trim().slice(0, 5);
  const description = String(body?.description ?? '').trim();

  const errors: string[] = [];
  if (!(CN_AREAS as readonly string[]).includes(area)) errors.push('Select a valid collection area.');
  if (!(CN_WASTE_TYPES as readonly string[]).includes(wasteType)) errors.push('Select a valid waste type.');
  if (!(CN_DAYS as readonly string[]).includes(collectionDay)) errors.push('Select a valid collection day.');
  if (!isValidDateISO(collectionDate)) {
    errors.push('Enter a valid collection date (YYYY-MM-DD).');
  } else {
    const actual = weekdayFromISO(collectionDate);
    if (collectionDay && actual !== collectionDay) {
      errors.push(`Day mismatch: ${collectionDate} falls on a ${actual}, not ${collectionDay}.`);
    }
  }
  if (!isValidTime(startTime) || !isValidTime(endTime)) {
    errors.push('Enter valid start and end times (HH:MM).');
  } else if (endTime <= startTime) {
    errors.push('End time must be later than start time.');
  }

  return { area, wasteType, collectionDay, collectionDate, startTime, endTime, description, errors };
}

app.post(
  '/api/admin/schedules.php',
  requireAuth,
  requireRole('admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const v = validateSchedulePayload(req.body ?? {});
      if (v.errors.length) {
        res.status(422).json({ ok: false, error: v.errors.join(' '), errors: v.errors });
        return;
      }
      const dup = await getDuplicateSchedule(v.area, v.wasteType, v.collectionDate);
      if (dup) {
        res.status(409).json({
          ok: false,
          error: 'Duplicate schedule blocked: A route already exists for this area, waste type, and date.',
        });
        return;
      }
      const created = await createScheduleRow({
        area: v.area,
        wasteType: v.wasteType,
        collectionDay: v.collectionDay,
        collectionDate: v.collectionDate,
        startTime: v.startTime,
        endTime: v.endTime,
        description: v.description || null,
        createdBy: req.dbUser!.id,
      });
      res.status(201).json({ ok: true, message: 'Schedule created successfully.', schedule: created });
    } catch (error) {
      sendServerError(res, 'admin schedule create', error);
    }
  },
);

const handleAdminScheduleUpdate = async (req: AuthRequest, res: Response) => {
  try {
    const sid = Number(req.body?.schedule_id ?? 0);
    if (!Number.isInteger(sid) || sid <= 0) {
      res.status(400).json({ ok: false, error: 'Valid schedule_id is required.' });
      return;
    }
    const v = validateSchedulePayload(req.body ?? {});
    if (v.errors.length) {
      res.status(422).json({ ok: false, error: v.errors.join(' '), errors: v.errors });
      return;
    }
    const dup = await getDuplicateSchedule(v.area, v.wasteType, v.collectionDate, sid);
    if (dup) {
      res.status(409).json({
        ok: false,
        error: 'Duplicate schedule blocked: A route already exists for this area, waste type, and date.',
      });
      return;
    }
    const updated = await updateScheduleRow(sid, {
      area: v.area,
      wasteType: v.wasteType,
      collectionDay: v.collectionDay,
      collectionDate: v.collectionDate,
      startTime: v.startTime,
      endTime: v.endTime,
      description: v.description || null,
    });
    if (!updated) {
      res.status(404).json({ ok: false, error: 'Schedule not found.' });
      return;
    }
    res.json({ ok: true, message: 'Schedule updated successfully.', schedule: updated });
  } catch (error) {
    sendServerError(res, 'admin schedule update', error);
  }
};
app.put('/api/admin/schedules.php', requireAuth, requireRole('admin'), handleAdminScheduleUpdate);
app.patch('/api/admin/schedules.php', requireAuth, requireRole('admin'), handleAdminScheduleUpdate);

app.delete(
  '/api/admin/schedules.php',
  requireAuth,
  requireRole('admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const sid = Number(req.query.id ?? req.body?.schedule_id ?? 0);
      if (!Number.isInteger(sid) || sid <= 0) {
        res.status(400).json({ ok: false, error: 'Valid schedule_id is required.' });
        return;
      }
      const deleted = await deleteScheduleRow(sid);
      if (!deleted) {
        res.status(404).json({ ok: false, error: 'Schedule not found.' });
        return;
      }
      res.json({ ok: true, message: 'Schedule deleted successfully.' });
    } catch (error) {
      sendServerError(res, 'admin schedule delete', error);
    }
  },
);

app.get(
  '/api/admin/complaints.php',
  requireAuth,
  requireRole('admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const rows = await listAllComplaintsForAdmin(
        String(req.query.q ?? '').trim(),
        String(req.query.status ?? '').trim(),
      );
      res.json({ ok: true, complaints: rows });
    } catch (error) {
      sendServerError(res, 'admin complaints', error);
    }
  },
);

app.get(
  '/api/admin/complaint-details.php',
  requireAuth,
  requireRole('admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const cid = Number(req.query.id ?? 0);
      if (!Number.isInteger(cid) || cid <= 0) {
        res.status(400).json({ ok: false, error: 'Valid complaint ID is required.' });
        return;
      }
      const detail = await getComplaintDetail(cid);
      if (!detail) {
        res.status(404).json({ ok: false, error: 'Complaint not found.' });
        return;
      }
      res.json({ ok: true, ...detail });
    } catch (error) {
      sendServerError(res, 'admin complaint detail', error);
    }
  },
);

const handleAdminComplaintUpdate = async (req: AuthRequest, res: Response) => {
  try {
    const cid = Number(req.body?.complaint_id ?? 0);
    const status = String(req.body?.status ?? '').trim();
    const comment = String(req.body?.admin_comment ?? '').trim();
    if (!Number.isInteger(cid) || cid <= 0 || !(CN_STATUSES as readonly string[]).includes(status)) {
      res.status(422).json({
        ok: false,
        error: 'Valid complaint_id and status (Pending, In Progress, Resolved) are required.',
      });
      return;
    }
    const updated = await updateComplaintStatusWithAudit({
      complaintId: cid,
      adminId: req.dbUser!.id,
      status,
      adminComment: comment,
    });
    if (!updated) {
      res.status(404).json({ ok: false, error: 'Complaint not found.' });
      return;
    }
    res.json({
      ok: true,
      message: `Complaint #${cid} updated to ${status} and resident notified.`,
    });
  } catch (error) {
    sendServerError(res, 'admin complaint update', error);
  }
};
app.put('/api/admin/complaint-details.php', requireAuth, requireRole('admin'), handleAdminComplaintUpdate);
app.patch('/api/admin/complaint-details.php', requireAuth, requireRole('admin'), handleAdminComplaintUpdate);
app.post('/api/admin/complaint-details.php', requireAuth, requireRole('admin'), handleAdminComplaintUpdate);

app.get(
  '/api/admin/residents.php',
  requireAuth,
  requireRole('admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const residents = await listResidentsForAdmin(String(req.query.q ?? '').trim());
      res.json({ ok: true, total: residents.length, residents });
    } catch (error) {
      sendServerError(res, 'admin residents', error);
    }
  },
);

app.get(
  '/api/admin/notifications.php',
  requireAuth,
  requireRole('admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await listUserNotifications(req.dbUser!.id);
      res.json({ ok: true, ...data });
    } catch (error) {
      sendServerError(res, 'admin notifications', error);
    }
  },
);

app.post('/api/admin/notifications.php', requireAuth, requireRole('admin'), handleResidentNotifRead);
app.patch('/api/admin/notifications.php', requireAuth, requireRole('admin'), handleResidentNotifRead);

app.get(
  '/api/admin/profile.php',
  requireAuth,
  requireRole('admin'),
  (req: AuthRequest, res: Response) => {
    res.json({ ok: true, profile: serializeUser(req.dbUser!) });
  },
);

const handleAdminProfileUpdate = async (req: AuthRequest, res: Response) => {
  try {
    const fullName = String(req.body?.full_name ?? '').trim();
    const phone = String(req.body?.phone ?? '').trim();
    if (fullName.length < 2) {
      res.status(422).json({ ok: false, error: 'Full name must be at least 2 characters.' });
      return;
    }
    const [updated] = await db
      .update(users)
      .set({ fullName: fullName.slice(0, 120), phone: phone || null, updatedAt: new Date() })
      .where(eq(users.id, req.dbUser!.id))
      .returning();
    res.json({ ok: true, message: 'Profile updated successfully.', profile: serializeUser(updated) });
  } catch (error) {
    sendServerError(res, 'admin profile update', error);
  }
};
app.put('/api/admin/profile.php', requireAuth, requireRole('admin'), handleAdminProfileUpdate);
app.patch('/api/admin/profile.php', requireAuth, requireRole('admin'), handleAdminProfileUpdate);

app.post('/api/admin/change-password.php', requireAuth, requireRole('admin'), (_req, res) => {
  res.status(400).json({
    ok: false,
    error: 'Passwords are managed by Google Sign-In for this account.',
  });
});

// ---------- VITE DEV / STATIC PRODUCTION ----------

async function start() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/^(?!\/api(?:\/|$)).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CleanNeighbour server listening on http://0.0.0.0:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start CleanNeighbour server:', err);
  process.exit(1);
});
