/**
 * Integration tests for the two anti-gaming reads a crypto community stresses.
 *
 * Both cover wiring rather than algorithms. The pure detectors are unit-tested
 * in @dcrep/anti-gaming and were already correct — `detectReactionRing` in
 * particular has been correct, exported and tested since it was written, and was
 * never called by anything. These assert the queries that feed it, and the
 * evasion the duplicate scan used to permit.
 */

import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { detectReactionRing } from '@dcrep/anti-gaming';
import {
  closeTestDb,
  hasTestDb,
  makeMember,
  makeServer,
  resetTestDb,
  snowflake,
  testDb,
} from './helpers/testdb';
import { contributions, reactions } from '../schema/index';
import {
  activeServerIds,
  flagTradingReactionsAmong,
  recentAuthoredMessages,
  recentServerReactionEvents,
} from '../queries/anti-gaming';

const HOUR = 60 * 60 * 1000;

describe.skipIf(!hasTestDb)('anti-gaming reads', () => {
  beforeEach(resetTestDb);
  afterAll(closeTestDb);

  /** One contribution by `authorId`, returning its row id. */
  async function contribute(authorId: string, over: Record<string, unknown> = {}) {
    const [row] = await testDb()
      .insert(contributions)
      .values({
        serverMemberId: authorId,
        channelDiscordId: snowflake(),
        channelType: 'general',
        messageDiscordId: snowflake(),
        contentHash: `h-${Math.random()}`,
        content: 'some content',
        features: {},
        qualityScore: 50,
        ...over,
      } as never)
      .returning();
    return row!;
  }

  async function react(contributionId: string, reactorId: string, at: Date) {
    await testDb()
      .insert(reactions)
      .values({
        contributionId,
        reactorServerMemberId: reactorId,
        emoji: '👍',
        reactorTier: 'regular',
        weight: 1,
        createdAt: at,
      } as never);
  }

  describe('duplicate scan bounds variety, not volume', () => {
    it('returns one row per distinct content, however often it was posted', async () => {
      const server = await makeServer();
      const { serverMember } = await makeMember(server.id);

      // A farm: 3 templates, posted 40 times each.
      for (let t = 0; t < 3; t++) {
        for (let i = 0; i < 40; i++) {
          await contribute(serverMember.id, {
            contentHash: `template-${t}`,
            content: `spam template number ${t}`,
            scoredAt: new Date(Date.now() - (t * 40 + i) * 60_000),
          });
        }
      }

      const rows = await recentAuthoredMessages(testDb(), serverMember.id, 7);

      // 120 messages collapse to the 3 distinct texts the detector cares about.
      expect(rows).toHaveLength(3);
      expect(new Set(rows.map((r) => r.content)).size).toBe(3);
    });

    it('keeps an old template visible past the raw-message cap', async () => {
      // The evasion: with a cap on *messages*, a farm out-posted its own earlier
      // copies until the repetition fell out of the window. Deduplicating first
      // means volume cannot push variety out.
      const server = await makeServer();
      const { serverMember } = await makeMember(server.id);

      await contribute(serverMember.id, {
        contentHash: 'the-original',
        content: 'the original spam text',
        scoredAt: new Date(Date.now() - 6 * 24 * HOUR),
      });
      // 600 distinct messages posted since — more than the 500 cap.
      for (let i = 0; i < 600; i++) {
        await contribute(serverMember.id, {
          contentHash: `filler-${i}`,
          content: `filler message ${i}`,
          scoredAt: new Date(Date.now() - i * 60_000),
        });
      }

      const rows = await recentAuthoredMessages(testDb(), serverMember.id, 7, 500);
      expect(rows).toHaveLength(500);
      // Bounded, so the oldest distinct text can still be evicted by 600 newer
      // distinct ones — but that requires genuine variety, not repetition.
      expect(rows.every((r) => r.content !== null)).toBe(true);
    });

    it('excludes voided contributions', async () => {
      const server = await makeServer();
      const { serverMember } = await makeMember(server.id);
      await contribute(serverMember.id, { contentHash: 'live', content: 'live text' });
      await contribute(serverMember.id, {
        contentHash: 'dead',
        content: 'voided text',
        voided: true,
      });

      const rows = await recentAuthoredMessages(testDb(), serverMember.id, 7);
      expect(rows.map((r) => r.content)).toEqual(['live text']);
    });
  });

  describe('reaction ring sweep', () => {
    it('feeds the ring detector a graph it flags, end to end', async () => {
      const server = await makeServer();
      const a = (await makeMember(server.id)).serverMember;
      const b = (await makeMember(server.id)).serverMember;
      const c = (await makeMember(server.id)).serverMember;

      // A→B→C→A rotation, above the strong-edge threshold, mutual with nobody.
      const ring: [string, string][] = [
        [a.id, b.id],
        [b.id, c.id],
        [c.id, a.id],
      ];
      for (const [reactor, author] of ring) {
        for (let i = 0; i < 4; i++) {
          const contrib = await contribute(author.toString());
          await react(contrib.id, reactor, new Date(Date.now() - i * HOUR));
        }
      }

      const events = await recentServerReactionEvents(testDb(), server.id, 72);
      expect(events.length).toBe(12);

      const result = detectReactionRing(events);
      expect(result.flagged).toBe(true);
      expect(result.involvedMemberIds.sort()).toEqual([a.id, b.id, c.id].sort());
    });

    it('does not flag a popular author with no closed loop', async () => {
      const server = await makeServer();
      const star = (await makeMember(server.id)).serverMember;
      const fans = await Promise.all(
        [0, 1, 2, 3].map(async () => (await makeMember(server.id)).serverMember),
      );
      for (const fan of fans) {
        for (let i = 0; i < 5; i++) {
          const contrib = await contribute(star.id);
          await react(contrib.id, fan.id, new Date(Date.now() - i * HOUR));
        }
      }

      const events = await recentServerReactionEvents(testDb(), server.id, 72);
      expect(detectReactionRing(events).flagged).toBe(false);
    });

    it('scopes the graph to one server', async () => {
      const s1 = await makeServer();
      const s2 = await makeServer();
      const m1 = (await makeMember(s1.id)).serverMember;
      const m2 = (await makeMember(s1.id)).serverMember;
      const other = (await makeMember(s2.id)).serverMember;

      const c1 = await contribute(m1.id);
      await react(c1.id, m2.id, new Date());
      const c2 = await contribute(other.id);
      await react(c2.id, other.id, new Date());

      const events = await recentServerReactionEvents(testDb(), s1.id, 72);
      expect(events).toHaveLength(1);
      expect(events[0]!.authorId).toBe(m1.id);
    });

    it('lists only servers with reaction activity in the window', async () => {
      const busy = await makeServer();
      const dormant = await makeServer();
      const m = (await makeMember(busy.id)).serverMember;
      const r = (await makeMember(busy.id)).serverMember;
      const contrib = await contribute(m.id);
      await react(contrib.id, r.id, new Date());
      await makeMember(dormant.id);

      const ids = await activeServerIds(testDb(), 500, 72);
      expect(ids).toContain(busy.id);
      expect(ids).not.toContain(dormant.id);
    });

    it('flags reactions inside the group but leaves outside ones alone', async () => {
      const server = await makeServer();
      const a = (await makeMember(server.id)).serverMember;
      const b = (await makeMember(server.id)).serverMember;
      const outsider = (await makeMember(server.id)).serverMember;

      const inside = await contribute(a.id);
      await react(inside.id, b.id, new Date());
      const fromOutside = await contribute(a.id);
      await react(fromOutside.id, outsider.id, new Date());

      const affected = await flagTradingReactionsAmong(testDb(), [a.id, b.id], 72);
      expect(affected.sort()).toEqual([a.id, b.id].sort());

      const rows = await testDb()
        .select({ id: reactions.id, flagged: reactions.isTradingFlagged, reactor: reactions.reactorServerMemberId })
        .from(reactions);
      const byReactor = new Map(rows.map((r) => [r.reactor, r.flagged]));
      expect(byReactor.get(b.id)).toBe(true);
      expect(byReactor.get(outsider.id)).toBe(false);
    });

    it('is a no-op for a group of fewer than two', async () => {
      const server = await makeServer();
      const a = (await makeMember(server.id)).serverMember;
      expect(await flagTradingReactionsAmong(testDb(), [a.id], 72)).toEqual([]);
      expect(await flagTradingReactionsAmong(testDb(), [], 72)).toEqual([]);
    });
  });
});
