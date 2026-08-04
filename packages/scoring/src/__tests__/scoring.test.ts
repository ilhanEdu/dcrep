import { describe, expect, it } from 'vitest';
import type { ContributionFeatures } from '@dcrep/shared';
import { DEFAULT_TIERS } from '@dcrep/shared';
import {
  aggregateImpact,
  aggregateQuality,
  aggregateValidation,
  applyDecay,
  buildLadder,
  capEndorsements,
  computeArchetypes,
  computeBase,
  computeComposite,
  computeConsistency,
  createPenalty,
  evaluateBadges,
  isLowEffort,
  nextTier,
  normalizeWeights,
  scoreContributionQuality,
  tierForScore,
  totalPenalties,
  validateLadder,
} from '../index.js';

const features = (over: Partial<ContributionFeatures> = {}): ContributionFeatures => ({
  length: 120,
  hasCodeBlock: false,
  linkCount: 0,
  hasList: false,
  hasSteps: false,
  mentionsCount: 0,
  isThreadReply: false,
  isQuestion: false,
  ...over,
});

describe('quality — per contribution', () => {
  it('scores bare low-effort chatter near zero', () => {
    const q = scoreContributionQuality({
      content: 'gm',
      channelType: 'general',
      features: features({ length: 2 }),
    });
    expect(q).toBeLessThan(10);
  });

  it('flags stacked low-effort tokens', () => {
    expect(isLowEffort('gm +1 lol', features({ length: 9 }))).toBe(true);
    expect(isLowEffort('Here is a real explanation of the bug', features({ length: 38 }))).toBe(
      false,
    );
  });

  it('rewards substantive answers with code in a help channel', () => {
    const q = scoreContributionQuality({
      content: 'The retry loop holds the connection open. Here is the fix and why it happens.',
      channelType: 'help',
      features: features({ length: 220, hasCodeBlock: true, hasSteps: true }),
    });
    expect(q).toBeGreaterThan(60);
  });

  it('voids quality for excluded channels and duplicates', () => {
    expect(
      scoreContributionQuality({
        content: 'anything',
        channelType: 'excluded',
        features: features(),
      }),
    ).toBe(0);
    expect(
      scoreContributionQuality({
        content: 'great original post about deployment',
        channelType: 'help',
        features: features({ length: 200 }),
        isDuplicate: true,
      }),
    ).toBe(0);
  });

  it('help channel scores higher than general for the same content', () => {
    const f = features({ length: 200, hasCodeBlock: true });
    const help = scoreContributionQuality({ content: 'x'.repeat(200), channelType: 'help', features: f });
    const general = scoreContributionQuality({ content: 'x'.repeat(200), channelType: 'general', features: f });
    expect(help).toBeGreaterThan(general);
  });
});

describe('quality — aggregate', () => {
  it('returns 0 for no contributions', () => {
    expect(aggregateQuality([])).toBe(0);
  });
  it('sustained quality beats a single great post', () => {
    const single = aggregateQuality([95]);
    const sustained = aggregateQuality(Array(15).fill(80));
    expect(sustained).toBeGreaterThan(single);
  });
});

describe('validation', () => {
  it('weights reactions by reactor tier', () => {
    const low = aggregateValidation({
      reactionTiers: ['observer', 'observer', 'observer'],
      peerEndorserTiers: [],
      modHighValueCount: 0,
      sparkedDiscussionCount: 0,
      threadReachCount: 0,
    });
    const high = aggregateValidation({
      reactionTiers: ['legend', 'legend', 'legend'],
      peerEndorserTiers: [],
      modHighValueCount: 0,
      sparkedDiscussionCount: 0,
      threadReachCount: 0,
    });
    expect(high).toBeGreaterThan(low);
  });

  it('observer endorsements are worth zero', () => {
    const v = aggregateValidation({
      reactionTiers: [],
      peerEndorserTiers: ['observer', 'observer'],
      modHighValueCount: 0,
      sparkedDiscussionCount: 0,
      threadReachCount: 0,
    });
    expect(v).toBe(0);
  });

  it('mod high-value endorsement is a large boost', () => {
    const v = aggregateValidation({
      reactionTiers: [],
      peerEndorserTiers: [],
      modHighValueCount: 1,
      sparkedDiscussionCount: 0,
      threadReachCount: 0,
    });
    expect(v).toBeGreaterThan(30);
  });

  it('reaction-trading override drops a reaction to 0.1', () => {
    const v = aggregateValidation({
      reactionTiers: ['legend'],
      reactionWeightOverrides: [0.1],
      peerEndorserTiers: [],
      modHighValueCount: 0,
      sparkedDiscussionCount: 0,
      threadReachCount: 0,
    });
    const full = aggregateValidation({
      reactionTiers: ['legend'],
      peerEndorserTiers: [],
      modHighValueCount: 0,
      sparkedDiscussionCount: 0,
      threadReachCount: 0,
    });
    expect(v).toBeLessThan(full);
  });

  it('caps endorsements at 5 per endorser per 24h', () => {
    const now = new Date('2026-06-19T12:00:00Z');
    const events = Array.from({ length: 8 }, (_, i) => ({
      endorserId: 'A',
      at: new Date(now.getTime() - i * 60_000),
    }));
    expect(capEndorsements(events, now)).toHaveLength(5);
  });
});

describe('impact', () => {
  it('bookmarks below the member threshold do not count', () => {
    const none = aggregateImpact({
      bookmarkMemberCounts: [1, 1],
      replyReferences: 0,
      solvedThreads: 0,
      crossReferences: 0,
      longLivedContributions: 0,
    });
    expect(none).toBe(0);
  });
  it('solved threads are high impact', () => {
    const i = aggregateImpact({
      bookmarkMemberCounts: [],
      replyReferences: 0,
      solvedThreads: 3,
      crossReferences: 0,
      longLivedContributions: 0,
    });
    expect(i).toBeGreaterThan(40);
  });
});

describe('consistency', () => {
  const mk = (n: number, now: Date) =>
    Array.from({ length: n }, (_, i) =>
      new Date(now.getTime() - i * 86_400_000).toISOString().slice(0, 10),
    );

  it('rewards a 30-day streak with the top bonus', () => {
    const now = new Date('2026-06-19T00:00:00Z');
    const r = computeConsistency({ activeDayKeys: mk(30, now), now });
    expect(r.currentStreak).toBe(30);
    expect(r.score).toBe(100);
  });

  it('single missed day does not break the streak (recovery grace)', () => {
    const now = new Date('2026-06-19T00:00:00Z');
    const days = mk(10, now).filter((_, i) => i !== 3); // drop one mid-streak day
    const r = computeConsistency({ activeDayKeys: days, now });
    expect(r.currentStreak).toBeGreaterThanOrEqual(9);
  });

  it('vacation days never break a streak', () => {
    const now = new Date('2026-06-19T00:00:00Z');
    const active = mk(5, now); // last 5 days
    const older = [mk(1, new Date(now.getTime() - 8 * 86_400_000))[0]!]; // day 8 ago
    const vac = [6, 7].map((d) => new Date(now.getTime() - d * 86_400_000).toISOString().slice(0, 10));
    const r = computeConsistency({ activeDayKeys: [...active, ...older], vacationDayKeys: vac, now });
    // 5 recent days + the day-8 active day, bridged by vacation (6,7) + grace (5) → 6.
    expect(r.currentStreak).toBe(6);
  });
});

describe('composite + tiers', () => {
  it('Base = weighted sum, Final = Base*10 − penalties', () => {
    const base = computeBase({ Q: 80, V: 60, I: 40, C: 100 });
    // 80*.35 + 60*.30 + 40*.20 + 100*.15 = 28+18+8+15 = 69
    expect(base).toBe(69);
    const r = computeComposite({ Q: 80, V: 60, I: 40, C: 100 }, 90);
    expect(r.score).toBe(69 * 10 - 90); // 600
    expect(r.tier).toBe('veteran');
  });

  it('clamps to 0..1000', () => {
    expect(computeComposite({ Q: 100, V: 100, I: 100, C: 100 }, 0).score).toBe(1000);
    expect(computeComposite({ Q: 0, V: 0, I: 0, C: 0 }, 50).score).toBe(0);
  });

  it('maps scores to the 7-tier ladder', () => {
    expect(tierForScore(0).tier).toBe('observer');
    expect(tierForScore(120).tier).toBe('contributor');
    expect(tierForScore(999).tier).toBe('legend');
  });

  it('nextTier reports points remaining', () => {
    const { next, pointsTo } = nextTier(90);
    expect(next?.tier).toBe('contributor');
    expect(pointsTo).toBe(10);
    expect(nextTier(1000).next).toBeNull();
  });

  it('validateLadder enforces 7 strictly-increasing tiers from 0', () => {
    expect(() => validateLadder([...DEFAULT_TIERS])).not.toThrow();
    expect(() => validateLadder([...DEFAULT_TIERS].slice(0, 6))).toThrow();
  });
});

describe('custom scoring weights', () => {
  it('normalizeWeights converts admin integers (sum 100) to fractions (sum 1)', () => {
    expect(normalizeWeights({ Q: 35, V: 30, I: 20, C: 15 })).toEqual({
      Q: 0.35,
      V: 0.3,
      I: 0.2,
      C: 0.15,
    });
  });

  it('normalizeWeights rejects anything that is not a valid 100-point split', () => {
    expect(normalizeWeights({ Q: 50, V: 30, I: 20, C: 15 })).toBeNull(); // sums to 115
    expect(normalizeWeights({ Q: 35, V: 30, I: 20 })).toBeNull(); // missing C
    expect(normalizeWeights({ Q: -10, V: 60, I: 30, C: 20 })).toBeNull(); // negative
    expect(normalizeWeights({ Q: 'a', V: 30, I: 20, C: 15 })).toBeNull();
    expect(normalizeWeights(null)).toBeNull();
    expect(normalizeWeights('35,30,20,15')).toBeNull();
  });

  it('computeBase actually honours custom weights', () => {
    const components = { Q: 100, V: 0, I: 0, C: 0 };
    // All weight on Q → base is Q itself, not the default 0.35 * Q.
    const allQ = normalizeWeights({ Q: 100, V: 0, I: 0, C: 0 })!;
    expect(computeBase(components, allQ)).toBe(100);
    expect(computeBase(components)).toBe(35);
  });

  it('computeComposite honours custom weights end to end', () => {
    const components = { Q: 100, V: 0, I: 0, C: 0 };
    const allQ = normalizeWeights({ Q: 100, V: 0, I: 0, C: 0 })!;
    const custom = computeComposite(components, 0, undefined, allQ);
    const preset = computeComposite(components, 0);
    expect(custom.score).toBe(1000);
    expect(preset.score).toBe(350);
    expect(custom.score).not.toBe(preset.score);
  });
});

describe('custom tier ladder', () => {
  const overrides = DEFAULT_TIERS.map((t) => ({ tierNumber: t.level, minScore: t.minScore }));

  it('buildLadder maps stored tier_configs rows onto the default ladder', () => {
    const ladder = buildLadder(overrides);
    expect(ladder).not.toBeNull();
    expect(ladder!.map((t) => t.minScore)).toEqual(DEFAULT_TIERS.map((t) => t.minScore));
    // Labels and colors are never admin-controlled.
    expect(ladder!.map((t) => t.label)).toEqual(DEFAULT_TIERS.map((t) => t.label));
  });

  it('buildLadder applies custom thresholds', () => {
    const raised = overrides.map((o) => (o.tierNumber === 6 ? { ...o, minScore: 950 } : o));
    const ladder = buildLadder(raised)!;
    expect(ladder[6]!.minScore).toBe(950);
    expect(tierForScore(900, ladder).tier).toBe('expert');
    expect(tierForScore(900).tier).toBe('legend'); // default ladder still says legend
  });

  it('buildLadder returns null on an unusable ladder so callers fall back', () => {
    expect(buildLadder(overrides.slice(0, 5))).toBeNull(); // incomplete
    expect(buildLadder(overrides.map((o) => ({ ...o, minScore: 100 })))).toBeNull(); // not increasing
    expect(
      buildLadder(overrides.map((o) => (o.tierNumber === 0 ? { ...o, minScore: 50 } : o))),
    ).toBeNull(); // lowest tier must start at 0
  });

  it('computeComposite tiers against the custom ladder', () => {
    const raised = overrides.map((o) => (o.tierNumber === 6 ? { ...o, minScore: 950 } : o));
    const ladder = buildLadder(raised)!;
    const components = { Q: 90, V: 90, I: 90, C: 90 };
    expect(computeComposite(components, 0, ladder).tier).toBe('expert');
    expect(computeComposite(components, 0).tier).toBe('legend');
  });
});

describe('penalties', () => {
  it('uses spec default amounts and reversibility', () => {
    const p = createPenalty({ type: 'sybil' });
    expect(p.amount).toBe(50);
    expect(p.isReversible).toBe(false);
    const ring = createPenalty({ type: 'endorsement_ring' });
    expect(ring.amount).toBe(30);
    expect(ring.isReversible).toBe(true);
  });
  it('manual penalty takes the supplied amount', () => {
    expect(createPenalty({ type: 'mod_manual', amount: 42 }).amount).toBe(42);
  });
  it('reversed penalties are excluded from the total', () => {
    const a = createPenalty({ type: 'spam_burst' });
    const b = { ...createPenalty({ type: 'duplicate' }), reversed: true };
    expect(totalPenalties([a, b])).toBe(15);
  });
});

describe('decay', () => {
  const last = new Date('2026-06-01T00:00:00Z');
  const now = new Date('2026-06-19T00:00:00Z'); // 18 days later

  it('does nothing inside the grace period', () => {
    const r = applyDecay({ currentScore: 500, lastActiveAt: now, now });
    expect(r.decayApplied).toBe(0);
  });

  it('decays after grace at the configured rate', () => {
    // 18 days inactive − 14 grace = 4 decay days × 2 = 8
    const r = applyDecay({ currentScore: 500, lastActiveAt: last, now });
    expect(r.decayApplied).toBe(8);
    expect(r.newScore).toBe(492);
  });

  it('respects tier-floor protection', () => {
    const veteran = DEFAULT_TIERS[4]!; // veteran tier — floor = its minScore
    const r = applyDecay({
      currentScore: veteran.minScore + 5,
      lastActiveAt: new Date('2026-01-01T00:00:00Z'),
      now,
      highestTierEverHeld: veteran,
    });
    expect(r.newScore).toBe(veteran.minScore);
    expect(r.floored).toBe(true);
  });

  it('is paused for vacation / server pause', () => {
    const r = applyDecay({ currentScore: 500, lastActiveAt: last, now, paused: true });
    expect(r.decayApplied).toBe(0);
  });
});

describe('archetypes', () => {
  it('a problem-solver is primarily a Helper', () => {
    const r = computeArchetypes({ solvedThreads: 20, helpAnswers: 40, resourcesShared: 2 });
    expect(r.primary).toBe('helper');
  });
  it('returns at most two secondary archetypes', () => {
    const r = computeArchetypes({
      solvedThreads: 10,
      resourcesShared: 8,
      showcasePosts: 6,
      endorsementsGiven: 5,
    });
    expect(r.secondary.length).toBeLessThanOrEqual(2);
    expect(r.secondary).not.toContain(r.primary);
  });
});

describe('badges', () => {
  const base = {
    scoredContributions: 1,
    solvedThreads: 0,
    tier: 'observer' as const,
    daysAtTopTier: 0,
    longestStreak: 0,
    distinctEndorsers: 0,
    sparkedDiscussions: 0,
    highImpactResources: 0,
    recoveredToTopTier: false,
  };

  it('awards first_blood on first scored contribution', () => {
    expect(evaluateBadges(base)).toContain('first_blood');
  });
  it('does not re-award held badges', () => {
    expect(evaluateBadges(base, ['first_blood'])).not.toContain('first_blood');
  });
  it('awards problem_solver at 25 solved threads', () => {
    expect(evaluateBadges({ ...base, solvedThreads: 25 })).toContain('problem_solver');
  });
});
