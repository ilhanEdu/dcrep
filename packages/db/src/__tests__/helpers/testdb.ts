/**
 * Integration-test database harness.
 *
 * These tests need a real Postgres — the bugs they cover (transaction rollback,
 * conditional UPDATE races, unique-constraint behaviour, upserts) are all
 * database semantics that a mock cannot express. Mocking the DB here would test
 * the mock.
 *
 * Point TEST_DATABASE_URL at a throwaway database and they run; leave it unset
 * and the whole suite skips with a clear message, so a laptop without Docker
 * isn't blocked. CI sets it against a service container.
 *
 * Every test runs inside a transaction that is rolled back afterwards, so the
 * suite is order-independent and leaves nothing behind.
 */

import { drizzle } from 'drizzle-orm/postgres-js';
import { sql } from 'drizzle-orm';
import postgres from 'postgres';
import * as schema from '../../schema/index';

export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
export const hasTestDb = Boolean(TEST_DATABASE_URL);

if (!hasTestDb) {
  console.warn(
    '[db tests] TEST_DATABASE_URL is not set — integration tests are SKIPPED. ' +
      'Run them with: TEST_DATABASE_URL=postgres://… npm -w @dcrep/db test',
  );
}

let client: ReturnType<typeof postgres> | null = null;

export function testDb() {
  if (!TEST_DATABASE_URL) throw new Error('TEST_DATABASE_URL is not set');
  // `max: 1` keeps every statement on one connection so transaction-scoped
  // fixtures behave predictably.
  client ??= postgres(TEST_DATABASE_URL, { max: 1, prepare: false, onnotice: () => {} });
  return drizzle(client, { schema });
}

export async function closeTestDb(): Promise<void> {
  await client?.end({ timeout: 5 });
  client = null;
}

/**
 * Truncate everything between tests. CASCADE follows the FK graph, so listing
 * the roots is enough and new child tables are picked up automatically.
 */
export async function resetTestDb(): Promise<void> {
  const db = testDb();
  await db.execute(sql`
    truncate table
      servers, members, promo_codes, waitlist, job_runs, funnel_events, web_events
    restart identity cascade
  `);
}

// ─── Fixtures ────────────────────────────────────────────────

let seq = 0;
/** Discord snowflakes are 17–20 digits; keep generated ones in range. */
export function snowflake(): string {
  seq += 1;
  return `${100000000000000000n + BigInt(seq)}`;
}

export async function makeServer(
  overrides: Partial<typeof schema.servers.$inferInsert> = {},
): Promise<typeof schema.servers.$inferSelect> {
  const db = testDb();
  const [row] = await db
    .insert(schema.servers)
    .values({
      discordGuildId: snowflake(),
      name: 'Test Guild',
      ownerDiscordId: snowflake(),
      setupComplete: true,
      ...overrides,
    })
    .returning();
  return row!;
}

export async function makeMember(
  serverId: string,
  overrides: Partial<typeof schema.serverMembers.$inferInsert> = {},
): Promise<{
  member: typeof schema.members.$inferSelect;
  serverMember: typeof schema.serverMembers.$inferSelect;
}> {
  const db = testDb();
  const [member] = await db
    .insert(schema.members)
    .values({ discordUserId: snowflake(), username: `user-${seq}` })
    .returning();
  const [serverMember] = await db
    .insert(schema.serverMembers)
    .values({ serverId, memberId: member!.id, ...overrides })
    .returning();
  return { member: member!, serverMember: serverMember! };
}
