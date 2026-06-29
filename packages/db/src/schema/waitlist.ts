import { pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { timestamps, waitlistStatusEnum } from './_shared';

/**
 * Closed-beta waitlist signups (public /waitlist form). Not tied to a Discord
 * guild — these are access requests captured before (or while) someone adds the
 * bot. The operator triages them in /admin and approves the actual server from
 * the Servers tab once the bot is installed.
 */
export const waitlist = pgTable('waitlist', {
  id: uuid('id').primaryKey().defaultRandom(),
  discordHandle: text('discord_handle'),
  email: text('email'),
  serverName: text('server_name').notNull(),
  note: text('note'),
  status: waitlistStatusEnum('status').notNull().default('pending'),
  ...timestamps,
});

export type WaitlistEntry = typeof waitlist.$inferSelect;
export type NewWaitlistEntry = typeof waitlist.$inferInsert;
