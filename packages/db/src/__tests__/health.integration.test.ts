/**
 * Integration tests for retention cohorts and server health.
 *
 * Both queries do date arithmetic and multi-table cohort joins that a unit test
 * can't meaningfully stand in for — the point is whether Postgres agrees with
 * the intent, so these run against a real database or not at all.
 */

import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  closeTestDb,
  hasTestDb,
  makeMember,
  makeServer,
  resetTestDb,
  snowflake,
  testDb,
} from './helpers/testdb';
import { contributions } from '../schema/index';
import { retentionCohorts, serverHealth } from '../queries/health';

const DAY_MS = 86_400_000;
const daysAgo = (n: number) => new Date(Date.now() - n * DAY_MS);

describe.skipIf(!hasTestDb)('server health', () => {
  beforeEach(resetTestDb);
  afterAll(closeTestDb);

  /** A scored contribution for `serverMemberId`, backdated to `at`. */
  async function contribute(serverMemberId: string, at: Date, voided = false) {
    await testDb().insert(contributions).values({
      serverMemberId,
      channelDiscordId: snowflake(),
      messageDiscordId: snowflake(),
      contentHash: Math.random().toString(36).slice(2),
      voided,
      createdAt: at,
    });
  }

  it('classifies servers by how recently they were active', async () => {
    const active = await makeServer({ name: 'Active' });
    const quiet = await makeServer({ name: 'Quiet' });
    const dormant = await makeServer({ name: 'Dormant' });
    const never = await makeServer({ name: 'Never' });

    const a = await makeMember(active.id);
    const q = await makeMember(quiet.id);
    const d = await makeMember(dormant.id);
    await makeMember(never.id); // a member, but no contributions

    await contribute(a.serverMember.id, daysAgo(2));
    await contribute(q.serverMember.id, daysAgo(20));
    await contribute(d.serverMember.id, daysAgo(90));

    const rows = await serverHealth(testDb());
    const byName = new Map(rows.map((r) => [r.name, r]));

    expect(byName.get('Active')!.status).toBe('active');
    expect(byName.get('Quiet')!.status).toBe('quiet');
    expect(byName.get('Dormant')!.status).toBe('dormant');
    expect(byName.get('Never')!.status).toBe('never');
    expect(byName.get('Never')!.lastActivity).toBeNull();
  });

  it('counts activity in the right windows and ignores voided rows', async () => {
    const server = await makeServer({ name: 'Counts' });
    const m = await makeMember(server.id);

    await contribute(m.serverMember.id, daysAgo(1));
    await contribute(m.serverMember.id, daysAgo(3));
    await contribute(m.serverMember.id, daysAgo(20));
    // Voided contributions are excluded from scoring, so counting them here
    // would report a server as healthier than it is.
    await contribute(m.serverMember.id, daysAgo(1), true);

    const [row] = await serverHealth(testDb());

    expect(row!.contributions7d).toBe(2);
    expect(row!.contributions30d).toBe(3);
  });

  it('counts members once regardless of how much they contributed', async () => {
    // The contributions join fans rows out; without DISTINCT the member count
    // would be the contribution count.
    const server = await makeServer({ name: 'Fanout' });
    const m = await makeMember(server.id);
    await makeMember(server.id);
    await contribute(m.serverMember.id, daysAgo(1));
    await contribute(m.serverMember.id, daysAgo(2));
    await contribute(m.serverMember.id, daysAgo(3));

    const [row] = await serverHealth(testDb());

    expect(row!.members).toBe(2);
  });
});

describe.skipIf(!hasTestDb)('retention cohorts', () => {
  beforeEach(resetTestDb);
  afterAll(closeTestDb);

  async function contribute(serverMemberId: string, at: Date) {
    await testDb().insert(contributions).values({
      serverMemberId,
      channelDiscordId: snowflake(),
      messageDiscordId: snowflake(),
      contentHash: Math.random().toString(36).slice(2),
      createdAt: at,
    });
  }

  it('reports week 0 as the servers active in their own install week', async () => {
    const s = await makeServer({ createdAt: daysAgo(2) });
    const m = await makeMember(s.id);
    await contribute(m.serverMember.id, daysAgo(1));

    const cohorts = await retentionCohorts(testDb(), 8);

    expect(cohorts).toHaveLength(1);
    expect(cohorts[0]!.size).toBe(1);
    expect(cohorts[0]!.retained[0]).toBe(1);
  });

  it('places later activity in the correct week offset', async () => {
    // Installed 3 weeks ago, still active this week — should land at W3, not W0.
    const s = await makeServer({ createdAt: daysAgo(21) });
    const m = await makeMember(s.id);
    await contribute(m.serverMember.id, daysAgo(21));
    await contribute(m.serverMember.id, daysAgo(1));

    const cohorts = await retentionCohorts(testDb(), 8);
    const cohort = cohorts[0]!;

    expect(cohort.size).toBe(1);
    expect(cohort.retained[0]).toBe(1);
    expect(cohort.retained[cohort.retained.length - 1]).toBe(1);
    expect(cohort.retained.length).toBeGreaterThan(1);
  });

  it('reports a cohort that never became active with no retained weeks', async () => {
    await makeServer({ createdAt: daysAgo(5) });

    const cohorts = await retentionCohorts(testDb(), 8);

    expect(cohorts).toHaveLength(1);
    expect(cohorts[0]!.size).toBe(1);
    expect(cohorts[0]!.retained).toHaveLength(0);
  });

  it('excludes servers installed before the window', async () => {
    await makeServer({ createdAt: daysAgo(200) });

    expect(await retentionCohorts(testDb(), 8)).toHaveLength(0);
  });
});
