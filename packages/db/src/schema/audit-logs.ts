import { index, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { servers } from './servers.js';
import { serverMembers } from './members.js';
import { auditActionEnum, timestamps } from './_shared.js';

/**
 * Immutable audit log of all admin/mod actions. Append-only: enforce no
 * UPDATE/DELETE at the application + RLS layer.
 */
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    serverId: uuid('server_id')
      .notNull()
      .references(() => servers.id, { onDelete: 'cascade' }),
    actorServerMemberId: uuid('actor_server_member_id').references(() => serverMembers.id, {
      onDelete: 'set null',
    }),
    action: auditActionEnum('action').notNull(),
    /** Target row/member id the action affected. */
    targetId: text('target_id'),
    details: jsonb('details').notNull().default({}),
    ...timestamps,
  },
  (t) => ({
    byServer: index('audit_by_server').on(t.serverId),
  }),
);

export type AuditLog = typeof auditLogs.$inferSelect;
export type NewAuditLog = typeof auditLogs.$inferInsert;
