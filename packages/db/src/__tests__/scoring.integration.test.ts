/**
 * Integration tests for the scoring path.
 *
 * The two headline audit findings live here — admin-configured weights and tier
 * thresholds were written to the database, rendered back in the UI, gated behind
 * a paid plan, and never read by the scoring engine. Unit tests on the pure
 * functions could not catch that, because the functions were correct; the wiring
 * was missing. These assert the wiring.
 */

import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import {
  closeTestDb,
  hasTestDb,
  makeMember,
  makeServer,
  resetTestDb,
  snowflake,
  testDb,
} from './helpers/testdb';
import { contributions, serverMembers, tierConfigs } from '../schema/index';
import { recomputeMemberScore } from '../queries/recompute';
import { invalidateScoringConfig } from '../queries/scoring-config';

const DAY = 24 * 60 * 60 * 1000;

/** A batch of strong contributions, so Q dominates and the score is non-trivial. */
async function seedContributions(serverMemberId: string, count = 12, quality = 90) {
  const rows = Array.from({ length: count }, (_, i) => ({
    serverMemberId,
    channelDiscordId: snowflake(),
    channelType: 'help' as const,
    messageDiscordId: snowflake(),
    contentHash: `hash-${serverMemberId}-${i}`,
    content: 'a substantive, genuinely helpful answer '.repeat(4),
    features: { length: 160, hasCodeBlock: true, linkCount: 1 },
    qualityScore: quality,
    // Spread across days so Consistency is non-zero too.
    scoredAt: new Date(Date.now() - i * DAY),
  }));
  await testDb().insert(contributions).values(rows);
}

describe.skipIf(!hasTestDb)('scoring integration', () => {
  beforeEach(async () => {
    await resetTestDb();
    invalidateScoringConfig();
  });
  afterAll(closeTestDb);

  it('writes a score and tier for a member with activity', async () => {
    const server = await makeServer();
    const { serverMember } = await makeMember(server.id);
    await seedContributions(serverMember.id);

    const result = await recomputeMemberScore(testDb(), serverMember.id);
    expect(result).not.toBeNull();
    expect(result!.current.score).toBeGreaterThan(0);

    const [row] = await testDb()
      .select()
      .from(serverMembers)
      .where(eq(serverMembers.id, serverMember.id));
    expect(row!.score).toBe(result!.current.score);
  });

  it('honours the server\'s custom component weights', async () => {
    // Two identical servers, different weightings. Only Q is non-zero, so a
    // server that weights Q at 100% must score far higher than the default 35%.
    const heavyQ = await makeServer({ config: { weights: { Q: 100, V: 0, I: 0, C: 0 } } });
    const defaults = await makeServer({ config: {} });

    const a = await makeMember(heavyQ.id);
    const b = await makeMember(defaults.id);
    await seedContributions(a.serverMember.id);
    await seedContributions(b.serverMember.id);

    const resA = await recomputeMemberScore(testDb(), a.serverMember.id);
    const resB = await recomputeMemberScore(testDb(), b.serverMember.id);

    expect(resA!.current.score).toBeGreaterThan(resB!.current.score);
  });

  it('ignores malformed weights rather than scoring against garbage', async () => {
    const broken = await makeServer({ config: { weights: { Q: 500, V: -20, I: 0, C: 0 } } });
    const defaults = await makeServer({ config: {} });

    const a = await makeMember(broken.id);
    const b = await makeMember(defaults.id);
    await seedContributions(a.serverMember.id);
    await seedContributions(b.serverMember.id);

    const resA = await recomputeMemberScore(testDb(), a.serverMember.id);
    const resB = await recomputeMemberScore(testDb(), b.serverMember.id);

    expect(resA!.current.score).toBe(resB!.current.score);
  });

  it('honours the server\'s custom tier ladder', async () => {
    const server = await makeServer();
    // Push every threshold above any achievable score — everyone stays Observer.
    await testDb()
      .insert(tierConfigs)
      .values(
        [0, 1, 2, 3, 4, 5, 6].map((tierNumber) => ({
          serverId: server.id,
          tierNumber,
          minScore: tierNumber === 0 ? 0 : 900 + tierNumber,
        })),
      );

    const { serverMember } = await makeMember(server.id);
    await seedContributions(serverMember.id);

    const result = await recomputeMemberScore(testDb(), serverMember.id);
    expect(result!.current.score).toBeGreaterThan(0);
    expect(result!.current.tier).toBe('observer');
  });

  it('falls back to the default ladder when tier_configs is incomplete', async () => {
    const server = await makeServer();
    // Only 3 of 7 rows — a partially-applied ladder would mis-tier everyone.
    await testDb()
      .insert(tierConfigs)
      .values(
        [0, 1, 2].map((tierNumber) => ({
          serverId: server.id,
          tierNumber,
          minScore: tierNumber * 900,
        })),
      );

    const { serverMember } = await makeMember(server.id);
    await seedContributions(serverMember.id);

    const withPartial = await recomputeMemberScore(testDb(), serverMember.id);

    const clean = await makeServer();
    const other = await makeMember(clean.id);
    await seedContributions(other.serverMember.id);
    const withDefaults = await recomputeMemberScore(testDb(), other.serverMember.id);

    expect(withPartial!.current.tier).toBe(withDefaults!.current.tier);
  });

  it('is idempotent — recomputing twice yields the same score', async () => {
    const server = await makeServer();
    const { serverMember } = await makeMember(server.id);
    await seedContributions(serverMember.id);

    const now = new Date();
    const first = await recomputeMemberScore(testDb(), serverMember.id, now);
    const second = await recomputeMemberScore(testDb(), serverMember.id, now);

    expect(second!.current.score).toBe(first!.current.score);
    expect(second!.tierChanged).toBe(false);
  });

  it('applies inactivity decay inside recompute, not as a competing write', async () => {
    // The regression this locks: decay used to be a second writer, so the next
    // recompute recalculated from the window and erased it.
    const server = await makeServer();
    const active = await makeMember(server.id);
    const idle = await makeMember(server.id, {
      lastActive: new Date(Date.now() - 40 * DAY),
    });

    // Identical activity, all inside the 30-day window.
    await seedContributions(active.serverMember.id, 12, 90);
    await seedContributions(idle.serverMember.id, 12, 90);

    const activeRes = await recomputeMemberScore(testDb(), active.serverMember.id);
    const idleRes = await recomputeMemberScore(testDb(), idle.serverMember.id);

    expect(idleRes!.current.score).toBeLessThan(activeRes!.current.score);

    // And it stays decayed across repeat recomputes.
    const again = await recomputeMemberScore(testDb(), idle.serverMember.id);
    expect(again!.current.score).toBe(idleRes!.current.score);
  });

  it('writes exactly one score_history row per member per day', async () => {
    const server = await makeServer();
    const { serverMember } = await makeMember(server.id);
    await seedContributions(serverMember.id);

    // Concurrent recomputes used to race the read-then-insert and duplicate the
    // daily snapshot, which then corrupted the delta the admin feed reads.
    await Promise.all([
      recomputeMemberScore(testDb(), serverMember.id),
      recomputeMemberScore(testDb(), serverMember.id),
      recomputeMemberScore(testDb(), serverMember.id),
    ]);

    const rows = await testDb().query.scoreHistory.findMany({
      where: (h, { eq: e }) => e(h.serverMemberId, serverMember.id),
    });
    expect(rows).toHaveLength(1);
  });
});
