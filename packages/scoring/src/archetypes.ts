/**
 * Archetype engine — assigns 1 primary + up to 2 secondary archetypes from a
 * member's behavioral signal mix. Recomputed monthly.
 *
 * Helper     — answers questions, marks threads solved
 * Researcher — shares resources, long-form, links
 * Builder    — showcases work, shares code
 * Curator    — bookmarks/organizes, surfaces references
 * Mentor     — endorses others, guides newcomers
 * Connector  — sparks discussion, cross-channel references
 * Anchor     — consistent, long-lived presence
 */

import { ARCHETYPES } from '@dcrep/shared';
import type { Archetype, ArchetypeResult } from '@dcrep/shared';

export interface ArchetypeSignals {
  solvedThreads: number;
  helpAnswers: number;
  resourcesShared: number;
  longFormPosts: number;
  showcasePosts: number;
  codeShares: number;
  bookmarksGiven: number;
  crossReferences: number;
  endorsementsGiven: number;
  repliesToNewcomers: number;
  sparkedDiscussions: number;
  activeDays: number;
  longLivedContributions: number;
}

const ZERO: ArchetypeSignals = {
  solvedThreads: 0,
  helpAnswers: 0,
  resourcesShared: 0,
  longFormPosts: 0,
  showcasePosts: 0,
  codeShares: 0,
  bookmarksGiven: 0,
  crossReferences: 0,
  endorsementsGiven: 0,
  repliesToNewcomers: 0,
  sparkedDiscussions: 0,
  activeDays: 0,
  longLivedContributions: 0,
};

/** Weighted contribution of each signal to each archetype. */
function archetypeScores(s: ArchetypeSignals): Record<Archetype, number> {
  return {
    helper: s.solvedThreads * 3 + s.helpAnswers * 1.5,
    researcher: s.resourcesShared * 2 + s.longFormPosts * 1.5,
    builder: s.showcasePosts * 2 + s.codeShares * 2,
    curator: s.bookmarksGiven * 1.5 + s.crossReferences * 1.5,
    mentor: s.endorsementsGiven * 1.5 + s.repliesToNewcomers * 2,
    connector: s.sparkedDiscussions * 2 + s.crossReferences * 1,
    anchor: s.activeDays * 0.8 + s.longLivedContributions * 1.5,
  };
}

export function computeArchetypes(partial: Partial<ArchetypeSignals>): ArchetypeResult {
  const s = { ...ZERO, ...partial };
  const scores = archetypeScores(s);

  const ranked = ([...ARCHETYPES] as Archetype[])
    .map((a) => ({ a, score: scores[a] }))
    .sort((x, y) => y.score - x.score);

  const primary = ranked[0]!.a;
  const secondary = ranked
    .slice(1)
    .filter((r) => r.score > 0)
    .slice(0, 2)
    .map((r) => r.a);

  return { primary, secondary };
}
