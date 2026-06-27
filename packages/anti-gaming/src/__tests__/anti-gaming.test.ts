import { describe, expect, it } from 'vitest';
import {
  computeFloodingWeights,
  countBursts,
  detectChannelFlooding,
  detectDuplicate,
  detectFakeHelpful,
  detectModAbuse,
  detectReactionRing,
  detectReactionTrading,
  detectSpamBurst,
  detectSybilClusters,
  findCycles,
  floodingMultiplier,
  helpCreditMultiplier,
  isSelfEndorsement,
  isSuspectEndorser,
  qualifiesAsHelpful,
  scanReactionPairs,
  sybilWeight,
  type ReactionEvent,
} from '../index.js';

const now = new Date('2026-06-19T12:00:00Z');
const minsAgo = (m: number) => new Date(now.getTime() - m * 60_000);
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000);

describe('reaction trading', () => {
  it('flags >=5 mutual reactions within 72h and reduces weight to 0.1', () => {
    const events: ReactionEvent[] = [];
    for (let i = 0; i < 4; i++) {
      events.push({ reactorId: 'A', authorId: 'B', at: minsAgo(i * 10) });
      events.push({ reactorId: 'B', authorId: 'A', at: minsAgo(i * 10 + 0.2) });
    }
    const r = detectReactionTrading('A', 'B', events, now);
    expect(r.flagged).toBe(true);
    expect(r.action.weightMultiplier).toBe(0.1);
    expect(r.evidence.immediatePairs).toBeGreaterThan(0);
  });

  it('does not flag ordinary one-directional reactions', () => {
    const events: ReactionEvent[] = Array.from({ length: 6 }, (_, i) => ({
      reactorId: 'A',
      authorId: 'B',
      at: minsAgo(i),
    }));
    expect(detectReactionTrading('A', 'B', events, now).flagged).toBe(false);
  });

  it('scanReactionPairs surfaces suspect pairs from a log', () => {
    const events: ReactionEvent[] = [];
    for (let i = 0; i < 5; i++) {
      events.push({ reactorId: 'X', authorId: 'Y', at: minsAgo(i) });
      events.push({ reactorId: 'Y', authorId: 'X', at: minsAgo(i + 0.1) });
    }
    expect(scanReactionPairs(events, now).length).toBe(1);
  });

  it('detectReactionRing catches a rotating A→B→C→A ring that pairwise misses', () => {
    const events: ReactionEvent[] = [];
    for (let i = 0; i < 3; i++) {
      events.push({ reactorId: 'A', authorId: 'B', at: minsAgo(i) });
      events.push({ reactorId: 'B', authorId: 'C', at: minsAgo(i + 0.1) });
      events.push({ reactorId: 'C', authorId: 'A', at: minsAgo(i + 0.2) });
    }
    // No pair is mutual, so pairwise detection stays silent…
    expect(scanReactionPairs(events, now).length).toBe(0);
    // …but the ring scan flags the closed loop and down-weights it.
    const r = detectReactionRing(events, now);
    expect(r.flagged).toBe(true);
    expect(r.action.weightMultiplier).toBe(0.1);
    expect((r.involvedMemberIds as string[]).sort()).toEqual(['A', 'B', 'C']);
  });

  it('detectReactionRing leaves a popular author (no closed loop) alone', () => {
    const events: ReactionEvent[] = [];
    for (const fan of ['A', 'B', 'C', 'D']) {
      for (let i = 0; i < 4; i++) events.push({ reactorId: fan, authorId: 'STAR', at: minsAgo(i) });
    }
    expect(detectReactionRing(events, now).flagged).toBe(false);
  });
});

describe('endorsement rings', () => {
  it('finds a 3-node cycle', () => {
    const edges = [
      { endorserId: 'A', targetId: 'B', at: now },
      { endorserId: 'B', targetId: 'C', at: now },
      { endorserId: 'C', targetId: 'A', at: now },
    ];
    const cycles = findCycles(edges, 3);
    expect(cycles).toHaveLength(1);
    expect(cycles[0]).toHaveLength(3);
  });

  it('ignores a simple two-way pair as a 3-cycle', () => {
    const edges = [
      { endorserId: 'A', targetId: 'B', at: now },
      { endorserId: 'B', targetId: 'A', at: now },
    ];
    expect(findCycles(edges, 3)).toHaveLength(0);
  });
});

describe('sybil', () => {
  it('treats <14-day and zero-contribution accounts as suspect', () => {
    expect(isSuspectEndorser({ endorserId: 'n', targetId: 't', accountCreatedAt: daysAgo(3), contributionCount: 10, at: now }, now)).toBe(true);
    expect(isSuspectEndorser({ endorserId: 'z', targetId: 't', accountCreatedAt: daysAgo(400), contributionCount: 0, at: now }, now)).toBe(true);
    expect(isSuspectEndorser({ endorserId: 'g', targetId: 't', accountCreatedAt: daysAgo(400), contributionCount: 5, at: now }, now)).toBe(false);
  });

  it('caps suspect endorsement weight at 0.2', () => {
    const e = { endorserId: 'n', targetId: 't', accountCreatedAt: daysAgo(2), contributionCount: 0, at: now };
    expect(sybilWeight(e, 2.5, now)).toBe(0.2);
  });

  it('flags 3+ new accounts endorsing the same target', () => {
    const endorsers = ['a', 'b', 'c'].map((id) => ({
      endorserId: id,
      targetId: 'victim',
      accountCreatedAt: daysAgo(1),
      contributionCount: 0,
      at: now,
    }));
    const flags = detectSybilClusters(endorsers, now);
    expect(flags[0]?.flagged).toBe(true);
    expect(flags[0]?.involvedMemberIds).toContain('victim');
  });
});

describe('spam burst', () => {
  it('counts a burst of 10 short messages in 5 min', () => {
    const msgs = Array.from({ length: 10 }, (_, i) => ({
      at: minsAgo(4 - i * 0.4),
      length: 5,
      channelType: 'general' as const,
    }));
    expect(countBursts(msgs)).toBe(1);
  });

  it('penalizes on the 3rd repeated burst', () => {
    const msgs = Array.from({ length: 30 }, (_, i) => ({
      at: new Date(now.getTime() - i * 20_000),
      length: 5,
      channelType: 'general' as const,
    }));
    const r = detectSpamBurst('A', msgs);
    expect(r.flagged).toBe(true);
    expect(r.action.penaltyPoints).toBe(15);
  });

  it('exempts burst_allowed channels', () => {
    const msgs = Array.from({ length: 15 }, (_, i) => ({
      at: minsAgo(i * 0.2),
      length: 5,
      channelType: 'burst_allowed' as const,
    }));
    expect(detectSpamBurst('A', msgs).flagged).toBe(false);
  });
});

describe('content duplication', () => {
  it('flags >=80% similar repeats within 7 days', () => {
    const candidate = { id: '2', content: 'how do i deploy the app to production server', at: now };
    const prior = [{ id: '1', content: 'how do i deploy the app to production server today', at: daysAgo(1) }];
    const r = detectDuplicate('A', candidate, prior, now);
    expect(r.flagged).toBe(true);
    expect(r.action.penaltyPoints).toBe(5);
  });

  it('does not flag distinct content', () => {
    const candidate = { id: '2', content: 'completely different topic about databases', at: now };
    const prior = [{ id: '1', content: 'the weather is nice today outside', at: daysAgo(1) }];
    expect(detectDuplicate('A', candidate, prior, now).flagged).toBe(false);
  });
});

describe('channel flooding', () => {
  it('applies 60% diminishing returns', () => {
    expect(floodingMultiplier(0)).toBe(1);
    expect(floodingMultiplier(1)).toBeCloseTo(0.6);
    expect(floodingMultiplier(2)).toBeCloseTo(0.36);
  });
  it('weights repeated messages in one channel down', () => {
    const weights = computeFloodingWeights([
      { channelId: 'c1', at: minsAgo(3) },
      { channelId: 'c1', at: minsAgo(2) },
      { channelId: 'c2', at: minsAgo(1) },
    ]);
    expect(weights[0]).toBe(1);
    expect(weights[1]).toBeCloseTo(0.6);
    expect(weights[2]).toBe(1); // different channel resets
  });
  it('flags exceeding the daily cap', () => {
    const msgs = Array.from({ length: 25 }, () => ({ channelId: 'c1', at: now }));
    expect(detectChannelFlooding('A', msgs).flagged).toBe(true);
  });
});

describe('mod abuse', () => {
  it('blocks self-endorsement', () => {
    expect(isSelfEndorsement({ actorId: 'M', targetId: 'M', type: 'endorse', at: now })).toBe(true);
  });
  it('flags repeated same-target endorsements', () => {
    const actions = Array.from({ length: 3 }, () => ({
      actorId: 'M',
      targetId: 'T',
      type: 'endorse' as const,
      at: daysAgo(1),
    }));
    const flags = detectModAbuse(actions, now);
    expect(flags.some((f) => f.evidence.reason === 'repeated_same_target')).toBe(true);
  });
});

describe('fake helpful', () => {
  const reply = (over: Partial<Parameters<typeof qualifiesAsHelpful>[0]> = {}) => ({
    memberId: 'A',
    length: 20,
    hasCodeBlock: false,
    linkCount: 0,
    hasSteps: false,
    postedAt: daysAgo(3),
    firstReactionAt: null,
    ...over,
  });

  it('rejects short, structureless replies', () => {
    expect(qualifiesAsHelpful(reply())).toBe(false);
    expect(detectFakeHelpful(reply(), now).flagged).toBe(true);
  });
  it('accepts a reply with code', () => {
    expect(qualifiesAsHelpful(reply({ hasCodeBlock: true }))).toBe(true);
  });
  it('halves credit when no reaction within 48h', () => {
    expect(helpCreditMultiplier(reply({ length: 200 }), now)).toBe(0.5);
  });
  it('keeps full credit when reacted in time', () => {
    const r = reply({ length: 200, postedAt: daysAgo(3), firstReactionAt: new Date(daysAgo(3).getTime() + 3_600_000) });
    expect(helpCreditMultiplier(r, now)).toBe(1);
  });
});
