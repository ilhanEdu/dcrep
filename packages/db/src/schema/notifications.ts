import { boolean, index, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { serverMembers } from './members.js';
import { notificationTypeEnum, timestamps } from './_shared.js';

/** In-app notifications (bell icon) for a member. */
export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    serverMemberId: uuid('server_member_id')
      .notNull()
      .references(() => serverMembers.id, { onDelete: 'cascade' }),
    type: notificationTypeEnum('type').notNull(),
    title: text('title').notNull(),
    body: text('body'),
    read: boolean('read').notNull().default(false),
    data: jsonb('data').notNull().default({}),
    ...timestamps,
  },
  (t) => ({
    byMemberRead: index('notif_by_member_read').on(t.serverMemberId, t.read),
  }),
);

export type Notification = typeof notifications.$inferSelect;
export type NewNotification = typeof notifications.$inferInsert;
