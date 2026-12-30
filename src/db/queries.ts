import { and, asc, desc, eq, gte, ilike, lte, ne, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  complaintUpdates,
  complaints,
  notifications,
  schedules,
  users,
} from './schema.ts';

export const CN_AREAS = [
  'Pampaimadu',
  'Kovilkulam',
  'Town Centre',
  'Vairavapuliyankulam',
  'Thonikkal',
  'Kandapuram',
] as const;

export const CN_WASTE_TYPES = [
  'Organic Waste',
  'Recyclable Waste',
  'General Waste',
  'Non-recyclable Waste',
] as const;

export const CN_DAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

export const CN_STATUSES = ['Pending', 'In Progress', 'Resolved'] as const;

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addDaysISO(days: number): string {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function isValidDateISO(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function weekdayFromISO(value: string): string {
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
}

export function isValidTime(value: string): boolean {
  return /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(value);
}

function dbWrapError(label: string, error: unknown): never {
  console.error(`[CleanNeighbour DB] ${label}:`, error);
  throw new Error('Database query failed. Please try again later.', { cause: error });
}

export async function generateCollectionReminders(onlyUserId?: number): Promise<number> {
  try {
    const start = todayISO();
    const tomorrow = addDaysISO(1);
    const maxDate = addDaysISO(7);

    const upcoming = await db
      .select()
      .from(schedules)
      .where(and(gte(schedules.collectionDate, start), lte(schedules.collectionDate, maxDate)))
      .orderBy(asc(schedules.collectionDate), asc(schedules.startTime));

    if (!upcoming.length) return 0;

    const residents = await db
      .select({ id: users.id, area: users.area })
      .from(users)
      .where(
        onlyUserId
          ? and(eq(users.id, onlyUserId), eq(users.role, 'resident'), eq(users.accountStatus, 'Active'))
          : and(eq(users.role, 'resident'), eq(users.accountStatus, 'Active')),
      );

    if (!residents.length) return 0;

    let inserted = 0;
    for (const s of upcoming) {
      const is24h = s.collectionDate === start || s.collectionDate === tomorrow;
      const notificationType = is24h ? 'reminder_24h' : 'reminder_7d';
      const label = is24h ? '24-Hour Reminder' : '7-Day Reminder';
      const title = `${label}: ${s.wasteType} Pickup (${s.area})`;
      const message = `${s.wasteType} collection for ${s.area} is scheduled on ${s.collectionDay} (${s.collectionDate}) from ${s.startTime.slice(0, 5)} to ${s.endTime.slice(0, 5)}.`;

      for (const r of residents) {
        if (r.area && r.area !== s.area) continue;
        const dedupeKey = `${notificationType}_${r.id}_${s.id}`;
        const res = await db
          .insert(notifications)
          .values({
            userId: r.id,
            scheduleId: s.id,
            notificationType,
            title,
            message,
            dedupeKey,
            isRead: false,
          })
          .onConflictDoNothing({ target: notifications.dedupeKey })
          .returning({ id: notifications.id });
        if (res.length > 0) inserted++;
      }
    }
    return inserted;
  } catch (error) {
    dbWrapError('generateCollectionReminders', error);
  }
}

export async function listSchedulesFiltered(filters: {
  q?: string;
  area?: string;
  wasteType?: string;
  collectionDay?: string;
  upcomingOnly?: boolean;
}) {
  try {
    const conds = [];
    if (filters.upcomingOnly) {
      conds.push(gte(schedules.collectionDate, todayISO()));
    }
    if (filters.area && (CN_AREAS as readonly string[]).includes(filters.area)) {
      conds.push(eq(schedules.area, filters.area));
    }
    if (filters.wasteType && (CN_WASTE_TYPES as readonly string[]).includes(filters.wasteType)) {
      conds.push(eq(schedules.wasteType, filters.wasteType));
    }
    if (filters.collectionDay && (CN_DAYS as readonly string[]).includes(filters.collectionDay)) {
      conds.push(eq(schedules.collectionDay, filters.collectionDay));
    }
    if (filters.q) {
      const pattern = `%${filters.q}%`;
      conds.push(
        or(
          ilike(schedules.area, pattern),
          ilike(schedules.wasteType, pattern),
          ilike(schedules.description, pattern),
        ),
      );
    }

    const rows = await db
      .select()
      .from(schedules)
      .where(conds.length ? and(...conds) : undefined)
      .orderBy(asc(schedules.collectionDate), asc(schedules.startTime));

    return rows.map((s) => ({
      schedule_id: s.id,
      area: s.area,
      waste_type: s.wasteType,
      collection_day: s.collectionDay,
      collection_date: s.collectionDate,
      start_time: s.startTime,
      end_time: s.endTime,
      description: s.description,
      created_by: s.createdBy,
      created_at: s.createdAt,
    }));
  } catch (error) {
    dbWrapError('listSchedulesFiltered', error);
  }
}

export async function getDuplicateSchedule(
  area: string,
  wasteType: string,
  collectionDate: string,
  excludeId?: number,
) {
  try {
    const conds = [
      eq(schedules.area, area),
      eq(schedules.wasteType, wasteType),
      eq(schedules.collectionDate, collectionDate),
    ];
    if (excludeId) conds.push(ne(schedules.id, excludeId));
    const found = await db
      .select({ id: schedules.id })
      .from(schedules)
      .where(and(...conds))
      .limit(1);
    return found[0] ?? null;
  } catch (error) {
    dbWrapError('getDuplicateSchedule', error);
  }
}

export async function createScheduleRow(input: {
  area: string;
  wasteType: string;
  collectionDay: string;
  collectionDate: string;
  startTime: string;
  endTime: string;
  description: string | null;
  createdBy: number;
}) {
  try {
    const [created] = await db.insert(schedules).values(input).returning();
    await generateCollectionReminders();
    return {
      schedule_id: created.id,
      area: created.area,
      waste_type: created.wasteType,
      collection_day: created.collectionDay,
      collection_date: created.collectionDate,
      start_time: created.startTime,
      end_time: created.endTime,
      description: created.description,
    };
  } catch (error) {
    dbWrapError('createScheduleRow', error);
  }
}

export async function updateScheduleRow(
  id: number,
  input: {
    area: string;
    wasteType: string;
    collectionDay: string;
    collectionDate: string;
    startTime: string;
    endTime: string;
    description: string | null;
  },
) {
  try {
    const [updated] = await db
      .update(schedules)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(schedules.id, id))
      .returning();
    if (!updated) return null;
    return {
      schedule_id: updated.id,
      area: updated.area,
      waste_type: updated.wasteType,
      collection_day: updated.collectionDay,
      collection_date: updated.collectionDate,
      start_time: updated.startTime,
      end_time: updated.endTime,
      description: updated.description,
    };
  } catch (error) {
    dbWrapError('updateScheduleRow', error);
  }
}

export async function deleteScheduleRow(id: number): Promise<boolean> {
  try {
    const deleted = await db.delete(schedules).where(eq(schedules.id, id)).returning({ id: schedules.id });
    return deleted.length > 0;
  } catch (error) {
    dbWrapError('deleteScheduleRow', error);
  }
}

export async function createComplaintWithNotifications(input: {
  userId: number;
  residentName: string;
  area: string;
  wasteType: string;
  expectedCollectionDate: string | null;
  subject: string;
  description: string;
}) {
  try {
    return await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(complaints)
        .values({
          userId: input.userId,
          area: input.area,
          wasteType: input.wasteType,
          expectedCollectionDate: input.expectedCollectionDate,
          subject: input.subject,
          description: input.description,
          status: 'Pending',
        })
        .returning();

      await tx.insert(complaintUpdates).values({
        complaintId: created.id,
        adminId: null,
        oldStatus: null,
        newStatus: 'Pending',
        adminComment: 'Complaint submitted by resident.',
      });

      await tx
        .insert(notifications)
        .values({
          userId: input.userId,
          complaintId: created.id,
          notificationType: 'complaint_submitted',
          title: `Complaint #${created.id} Submitted`,
          message: `Your missed ${input.wasteType} report for ${input.area} has been received and is Pending review.`,
          dedupeKey: `cmp_submit_res_${created.id}`,
        })
        .onConflictDoNothing({ target: notifications.dedupeKey });

      const admins = await tx
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.role, 'admin'), eq(users.accountStatus, 'Active')));

      for (const adm of admins) {
        await tx
          .insert(notifications)
          .values({
            userId: adm.id,
            complaintId: created.id,
            notificationType: 'new_complaint',
            title: `New Missed Pickup Complaint #${created.id}`,
            message: `${input.residentName} reported a missed ${input.wasteType} pickup in ${input.area}: ${input.subject}`,
            dedupeKey: `cmp_new_adm_${adm.id}_${created.id}`,
          })
          .onConflictDoNothing({ target: notifications.dedupeKey });
      }

      return {
        complaint_id: created.id,
        area: created.area,
        waste_type: created.wasteType,
        expected_collection_date: created.expectedCollectionDate,
        subject: created.subject,
        description: created.description,
        status: created.status,
        created_at: created.createdAt,
      };
    });
  } catch (error) {
    dbWrapError('createComplaintWithNotifications', error);
  }
}

export async function listResidentComplaints(userId: number, q?: string, status?: string) {
  try {
    const conds = [eq(complaints.userId, userId)];
    if (status && (CN_STATUSES as readonly string[]).includes(status)) {
      conds.push(eq(complaints.status, status));
    }
    if (q) {
      const p = `%${q}%`;
      conds.push(or(ilike(complaints.subject, p), ilike(complaints.description, p), ilike(complaints.area, p))!);
    }

    const rows = await db
      .select()
      .from(complaints)
      .where(and(...conds))
      .orderBy(desc(complaints.createdAt));

    const allMine = await db
      .select({ status: complaints.status })
      .from(complaints)
      .where(eq(complaints.userId, userId));

    const pending = allMine.filter((r) => r.status === 'Pending').length;
    const inProgress = allMine.filter((r) => r.status === 'In Progress').length;
    const resolved = allMine.filter((r) => r.status === 'Resolved').length;

    return {
      stats: { total: allMine.length, pending, in_progress: inProgress, resolved },
      complaints: rows.map((c) => ({
        complaint_id: c.id,
        area: c.area,
        waste_type: c.wasteType,
        expected_collection_date: c.expectedCollectionDate,
        subject: c.subject,
        description: c.description,
        status: c.status,
        admin_comment: c.adminComment,
        created_at: c.createdAt,
        updated_at: c.updatedAt,
      })),
    };
  } catch (error) {
    dbWrapError('listResidentComplaints', error);
  }
}

export async function getComplaintDetail(id: number, ownerUserId?: number) {
  try {
    const conds = [eq(complaints.id, id)];
    if (ownerUserId !== undefined) {
      conds.push(eq(complaints.userId, ownerUserId));
    }
    const rows = await db
      .select({
        complaint: complaints,
        residentName: users.fullName,
        residentEmail: users.email,
      })
      .from(complaints)
      .innerJoin(users, eq(complaints.userId, users.id))
      .where(and(...conds))
      .limit(1);

    if (!rows[0]) return null;

    const history = await db
      .select({
        update_id: complaintUpdates.id,
        old_status: complaintUpdates.oldStatus,
        new_status: complaintUpdates.newStatus,
        admin_comment: complaintUpdates.adminComment,
        created_at: complaintUpdates.createdAt,
        admin_name: users.fullName,
      })
      .from(complaintUpdates)
      .leftJoin(users, eq(complaintUpdates.adminId, users.id))
      .where(eq(complaintUpdates.complaintId, id))
      .orderBy(asc(complaintUpdates.createdAt));

    const c = rows[0].complaint;
    return {
      complaint: {
        complaint_id: c.id,
        user_id: c.userId,
        resident_name: rows[0].residentName,
        resident_email: rows[0].residentEmail,
        area: c.area,
        waste_type: c.wasteType,
        expected_collection_date: c.expectedCollectionDate,
        subject: c.subject,
        description: c.description,
        status: c.status,
        admin_comment: c.adminComment,
        created_at: c.createdAt,
        updated_at: c.updatedAt,
      },
      history,
    };
  } catch (error) {
    dbWrapError('getComplaintDetail', error);
  }
}

export async function updateComplaintStatusWithAudit(input: {
  complaintId: number;
  adminId: number;
  status: string;
  adminComment: string;
}) {
  try {
    return await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(complaints)
        .where(eq(complaints.id, input.complaintId))
        .limit(1);
      if (!existing) return null;

      await tx
        .update(complaints)
        .set({
          status: input.status,
          adminComment: input.adminComment || null,
          updatedAt: new Date(),
        })
        .where(eq(complaints.id, input.complaintId));

      await tx.insert(complaintUpdates).values({
        complaintId: input.complaintId,
        adminId: input.adminId,
        oldStatus: existing.status,
        newStatus: input.status,
        adminComment: input.adminComment || `Status updated to ${input.status}.`,
      });

      let msg = `Your missed ${existing.wasteType} complaint #${input.complaintId} for ${existing.area} has been updated to ${input.status}.`;
      if (input.adminComment) msg += ` Note: ${input.adminComment}`;

      await tx.insert(notifications).values({
        userId: existing.userId,
        complaintId: input.complaintId,
        notificationType: 'status_update',
        title: `Complaint #${input.complaintId} Updated to ${input.status}`,
        message: msg,
        dedupeKey: `cmp_upd_${input.complaintId}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      });

      return { id: input.complaintId, status: input.status };
    });
  } catch (error) {
    dbWrapError('updateComplaintStatusWithAudit', error);
  }
}

export async function listUserNotifications(userId: number) {
  try {
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt))
      .limit(100);
    const formatted = rows.map((n) => ({
      notification_id: n.id,
      complaint_id: n.complaintId,
      schedule_id: n.scheduleId,
      notification_type: n.notificationType,
      title: n.title,
      message: n.message,
      is_read: n.isRead,
      created_at: n.createdAt,
    }));
    return {
      unread_count: formatted.filter((n) => !n.is_read).length,
      notifications: formatted,
    };
  } catch (error) {
    dbWrapError('listUserNotifications', error);
  }
}

export async function markNotificationRead(userId: number, notificationId?: number) {
  try {
    if (notificationId) {
      await db
        .update(notifications)
        .set({ isRead: true })
        .where(and(eq(notifications.id, notificationId), eq(notifications.userId, userId)));
    } else {
      await db
        .update(notifications)
        .set({ isRead: true })
        .where(eq(notifications.userId, userId));
    }
  } catch (error) {
    dbWrapError('markNotificationRead', error);
  }
}

export async function getAdminStatsAndLists() {
  try {
    const [{ totalResidents }] = await db
      .select({ totalResidents: sql<number>`count(*)::int` })
      .from(users)
      .where(eq(users.role, 'resident'));

    const [{ totalSchedules }] = await db
      .select({ totalSchedules: sql<number>`count(*)::int` })
      .from(schedules);

    const allComplaints = await db
      .select({ status: complaints.status })
      .from(complaints);

    const pending = allComplaints.filter((c) => c.status === 'Pending').length;
    const progress = allComplaints.filter((c) => c.status === 'In Progress').length;
    const resolved = allComplaints.filter((c) => c.status === 'Resolved').length;

    const recentComplaints = await db
      .select({
        complaint_id: complaints.id,
        area: complaints.area,
        subject: complaints.subject,
        status: complaints.status,
        created_at: complaints.createdAt,
        resident_name: users.fullName,
      })
      .from(complaints)
      .innerJoin(users, eq(complaints.userId, users.id))
      .orderBy(desc(complaints.createdAt))
      .limit(5);

    const upcomingSchedules = (await listSchedulesFiltered({ upcomingOnly: true })).slice(0, 5);

    return {
      stats: {
        total_residents: totalResidents,
        total_schedules: totalSchedules,
        total_complaints: allComplaints.length,
        pending_complaints: pending,
        progress_complaints: progress,
        resolved_complaints: resolved,
      },
      recent_complaints: recentComplaints,
      upcoming_schedules: upcomingSchedules,
    };
  } catch (error) {
    dbWrapError('getAdminStatsAndLists', error);
  }
}

export async function listAllComplaintsForAdmin(q?: string, status?: string) {
  try {
    const conds = [];
    if (status && (CN_STATUSES as readonly string[]).includes(status)) {
      conds.push(eq(complaints.status, status));
    }
    if (q) {
      const p = `%${q}%`;
      conds.push(
        or(
          ilike(complaints.subject, p),
          ilike(complaints.area, p),
          ilike(users.fullName, p),
          ilike(users.email, p),
        )!,
      );
    }

    const rows = await db
      .select({
        complaint_id: complaints.id,
        resident_name: users.fullName,
        resident_email: users.email,
        area: complaints.area,
        waste_type: complaints.wasteType,
        subject: complaints.subject,
        status: complaints.status,
        created_at: complaints.createdAt,
      })
      .from(complaints)
      .innerJoin(users, eq(complaints.userId, users.id))
      .where(conds.length ? and(...conds) : undefined)
      .orderBy(desc(complaints.createdAt));

    return rows;
  } catch (error) {
    dbWrapError('listAllComplaintsForAdmin', error);
  }
}

export async function listResidentsForAdmin(q?: string) {
  try {
    const conds = [eq(users.role, 'resident')];
    if (q) {
      const p = `%${q}%`;
      conds.push(or(ilike(users.fullName, p), ilike(users.email, p), ilike(users.area, p))!);
    }

    const rows = await db
      .select({
        user_id: users.id,
        full_name: users.fullName,
        email: users.email,
        area: users.area,
        phone: users.phone,
        account_status: users.accountStatus,
        created_at: users.createdAt,
        complaint_count: sql<number>`count(${complaints.id})::int`,
      })
      .from(users)
      .leftJoin(complaints, eq(complaints.userId, users.id))
      .where(and(...conds))
      .groupBy(users.id)
      .orderBy(desc(users.createdAt));

    return rows;
  } catch (error) {
    dbWrapError('listResidentsForAdmin', error);
  }
}

export function serializeUser(u: typeof users.$inferSelect) {
  return {
    user_id: u.id,
    full_name: u.fullName,
    email: u.email,
    role: u.role,
    area: u.area,
    phone: u.phone ?? '',
    account_status: u.accountStatus,
    created_at: u.createdAt,
  };
}
