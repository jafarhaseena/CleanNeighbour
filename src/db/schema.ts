import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(), // Firebase Auth UID
    fullName: text('full_name').notNull(),
    email: text('email').notNull().unique(),
    role: text('role').notNull().default('resident'), // 'resident' | 'admin'
    area: text('area').notNull().default('Pampaimadu'),
    phone: text('phone'),
    accountStatus: text('account_status').notNull().default('Active'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_users_role').on(table.role),
    index('idx_users_status').on(table.accountStatus),
  ],
);

export const schedules = pgTable(
  'schedules',
  {
    id: serial('id').primaryKey(),
    area: text('area').notNull(),
    wasteType: text('waste_type').notNull(),
    collectionDay: text('collection_day').notNull(),
    collectionDate: text('collection_date').notNull(), // YYYY-MM-DD
    startTime: text('start_time').notNull(), // HH:MM
    endTime: text('end_time').notNull(), // HH:MM
    description: text('description'),
    createdBy: integer('created_by')
      .references(() => users.id, { onDelete: 'restrict' })
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_schedule_area_type_date').on(table.area, table.wasteType, table.collectionDate),
    index('idx_schedules_date').on(table.collectionDate),
  ],
);

export const complaints = pgTable(
  'complaints',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    area: text('area').notNull(),
    wasteType: text('waste_type').notNull(),
    expectedCollectionDate: text('expected_collection_date'),
    subject: text('subject').notNull(),
    description: text('description').notNull(),
    status: text('status').notNull().default('Pending'), // 'Pending' | 'In Progress' | 'Resolved'
    adminComment: text('admin_comment'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_complaints_user_id').on(table.userId),
    index('idx_complaints_status').on(table.status),
  ],
);

export const complaintUpdates = pgTable(
  'complaint_updates',
  {
    id: serial('id').primaryKey(),
    complaintId: integer('complaint_id')
      .references(() => complaints.id, { onDelete: 'cascade' })
      .notNull(),
    adminId: integer('admin_id').references(() => users.id, { onDelete: 'set null' }),
    oldStatus: text('old_status'),
    newStatus: text('new_status').notNull(),
    adminComment: text('admin_comment'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_complaint_updates_complaint').on(table.complaintId)],
);

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    complaintId: integer('complaint_id').references(() => complaints.id, { onDelete: 'cascade' }),
    scheduleId: integer('schedule_id').references(() => schedules.id, { onDelete: 'cascade' }),
    notificationType: text('notification_type').notNull(), // reminder_24h | reminder_7d | complaint_submitted | status_update | new_complaint | resident_activity
    title: text('title').notNull(),
    message: text('message').notNull(),
    dedupeKey: text('dedupe_key').unique(),
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_notifications_user_read').on(table.userId, table.isRead)],
);

export const usersRelations = relations(users, ({ many }) => ({
  schedules: many(schedules),
  complaints: many(complaints),
  notifications: many(notifications),
}));

export const schedulesRelations = relations(schedules, ({ one, many }) => ({
  creator: one(users, {
    fields: [schedules.createdBy],
    references: [users.id],
  }),
  notifications: many(notifications),
}));

export const complaintsRelations = relations(complaints, ({ one, many }) => ({
  resident: one(users, {
    fields: [complaints.userId],
    references: [users.id],
  }),
  updates: many(complaintUpdates),
  notifications: many(notifications),
}));

export const complaintUpdatesRelations = relations(complaintUpdates, ({ one }) => ({
  complaint: one(complaints, {
    fields: [complaintUpdates.complaintId],
    references: [complaints.id],
  }),
  admin: one(users, {
    fields: [complaintUpdates.adminId],
    references: [users.id],
  }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(users, {
    fields: [notifications.userId],
    references: [users.id],
  }),
  complaint: one(complaints, {
    fields: [notifications.complaintId],
    references: [complaints.id],
  }),
  schedule: one(schedules, {
    fields: [notifications.scheduleId],
    references: [schedules.id],
  }),
}));
