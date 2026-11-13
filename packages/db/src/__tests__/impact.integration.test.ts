/**
 * Integration tests for the Impact signals.
 *
 * Impact was 0 for every member because nothing wrote its inputs. These assert
 * the wiring end to end: a signal is recorded, and the recompute turns it into
 * a non-zero I. They also pin the farming guards, since each signal is worth
 * points and the cheapest attack on any of them is the author doing it alone.
 */

import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { closeTestDb, hasTestDb, makeMember, makeServer, resetTestDb, snowflake, testDb } from './helpers/testdb';
import { contributions } from '../schema/index';
import { markSolved, recordBookmark, recordReference, removeBookmark } from '../queries/impact';
import { recomputeMemberScore } from '../queries/recompute';
import { invalidateScoringConfig } from '../queries/scoring-config';

const DAY = 24 * 60 * 60 * 1000;

async function post(serverMemberId: string, opts: { channel?: string; type?: 'help' | 'general'; ageDays?: number } = {}) {
  const messageDiscordId = snowflake();
  await testDb().insert(contributions).values({
    serverMemberId,
    channelDiscordId: opts.channel ?? snowflake(),
    channelType: opts.type ?? 'help',
    messageDiscordId,
    contentHash: `hash-${messageDiscordId}`,
    features: { length: 160 },
    qualityScore: 80,
    scoredAt: new Date(Date.now() - (opts.ageDays ?? 0) * DAY),
  });
  return messageDiscordId;
}

const impactOf = async (serverMemberId: string) =>
  (await recomputeMemberScore(testDb(), serverMemberId))!.current.i;

describe.skipIf(!hasTestDb)('impact integration', () => {
  beforeEach(async () => {
    await resetTestDb();
    invalidateScoringConfig();
  });
  afterAll(closeTestDb);

  it('is zero with no signals', async () => {
    const server = await makeServer();
    const { serverMember: author } = await makeMember(server.id);
    await post(author.id);
    expect(await impactOf(author.id)).toBe(0);
  });

  it('counts replies and cross-references by distinct other members', async () => {
    const server = await makeServer();
    const { serverMember: author } = await makeMember(server.id);
    const { serverMember: a } = await makeMember(server.id);
    const { serverMember: b } = await makeMember(server.id);
    const msg = await post(author.id);

    expect(await recordReference(testDb(), msg, author.id, 'reply')).toBeNull(); // self
    expect(await recordReference(testDb(), msg, a.id, 'reply')).toBe(author.id);
    await recordReference(testDb(), msg, a.id, 'reply'); // same member again
    const one = await impactOf(author.id);
    expect(one).toBeGreaterThan(0);

    await recordReference(testDb(), msg, b.id, 'reply');
    const two = await impactOf(author.id);
    expect(two).toBeGreaterThan(one);

    await recordReference(testDb(), msg, b.id, 'crossref');
    expect(await impactOf(author.id)).toBeGreaterThan(two);

    const [row] = await testDb().select().from(contributions).where(eq(contributions.messageDiscordId, msg));
    expect((row!.features as { refBy: string[] }).refBy).toHaveLength(2);
  });

  it('counts a bookmark only once two other members saved it', async () => {
    const server = await makeServer();
    const { serverMember: author } = await makeMember(server.id);
    const { serverMember: a } = await makeMember(server.id);
    const { serverMember: b } = await makeMember(server.id);
    const msg = await post(author.id);

    expect(await recordBookmark(testDb(), msg, author.id)).toBeNull();
    await recordBookmark(testDb(), msg, a.id);
    expect(await recordBookmark(testDb(), msg, a.id)).toBeNull(); // redelivery
    expect(await impactOf(author.id)).toBe(0);

    await recordBookmark(testDb(), msg, b.id);
    expect(await impactOf(author.id)).toBeGreaterThan(0);

    expect(await removeBookmark(testDb(), msg, b.id)).toBe(author.id);
    expect(await impactOf(author.id)).toBe(0);
  });

  it('allows one solved answer per help thread, never the asker\'s own', async () => {
    const server = await makeServer();
    const { serverMember: asker } = await makeMember(server.id);
    const { serverMember: helper } = await makeMember(server.id);
    const { serverMember: other } = await makeMember(server.id);
    const thread = snowflake();
    const own = await post(asker.id, { channel: thread });
    const answer = await post(helper.id, { channel: thread });
    const second = await post(other.id, { channel: thread });
    const offTopic = await post(helper.id, { type: 'general' });

    expect(await markSolved(testDb(), own, asker.id)).toBeNull();
    expect(await markSolved(testDb(), offTopic, asker.id)).toBeNull();
    expect(await markSolved(testDb(), answer, asker.id)).toBe(helper.id);
    expect(await markSolved(testDb(), second, asker.id)).toBeNull();

    expect(await impactOf(helper.id)).toBeGreaterThan(0);
    expect(await impactOf(other.id)).toBe(0);
  });

  it('credits longevity when someone engages a week after posting', async () => {
    const server = await makeServer();
    const { serverMember: author } = await makeMember(server.id);
    const { serverMember: a } = await makeMember(server.id);
    const fresh = await post(author.id);
    await recordReference(testDb(), fresh, a.id, 'reply');
    const freshOnly = await impactOf(author.id);

    const old = await post(author.id, { ageDays: 8 });
    await recordReference(testDb(), old, a.id, 'reply');
    // Two references (4 each) alone would be less than reference + longevity (8).
    const withLongevity = await impactOf(author.id);
    expect(withLongevity).toBeGreaterThan(freshOnly * 2);
  });
});
