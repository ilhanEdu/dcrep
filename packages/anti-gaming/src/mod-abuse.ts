/**
 * Mod / admin abuse detection.
 *
 *  - Self-endorsement is always blocked.
 *  - A mod endorsing the same target >= 3 times in 7 days is flagged.
 *  - An admin granting themselves score is flagged.
 * All mod/admin scoring actions must be written to the immutable audit log
 * (enforced at the data layer; this module only flags the abuse patterns).
 */

import { daysBetween } from '@dcrep/shared';
import { noFlag, type DetectionResult } from './types.js';
import { MOD_ABUSE } from './constants.js';

export interface ModAction {
  actorId: string;
  targetId: string;
  type: 'endorse' | 'penalty_reverse' | 'self_score';
  at: Date;
}

/** Self-endorsement is never permitted. */
export function isSelfEndorsement(action: ModAction): boolean {
  return action.actorId === action.targetId && action.type === 'endorse';
}

export function detectModAbuse(
  actions: ModAction[],
  now: Date = new Date(),
): DetectionResult[] {
  const results: DetectionResult[] = [];

  // Self-endorsement / self-score.
  for (const a of actions) {
    if (isSelfEndorsement(a) || (a.actorId === a.targetId && a.type === 'self_score')) {
      results.push({
        flagged: true,
        flagType: 'mod_abuse',
        involvedMemberIds: [a.actorId],
        evidence: { reason: 'self_action', type: a.type },
        action: { weightMultiplier: 0 },
      });
    }
  }

  // Same actor → same target >= N times within the window.
  const pairCounts = new Map<string, number>();
  for (const a of actions) {
    if (a.type !== 'endorse' || a.actorId === a.targetId) continue;
    if (daysBetween(now, a.at) > MOD_ABUSE.windowDays) continue;
    const key = `${a.actorId}->${a.targetId}`;
    pairCounts.set(key, (pairCounts.get(key) ?? 0) + 1);
  }
  for (const [key, count] of pairCounts) {
    if (count >= MOD_ABUSE.sameTargetCount) {
      const [actorId, targetId] = key.split('->') as [string, string];
      results.push({
        flagged: true,
        flagType: 'mod_abuse',
        involvedMemberIds: [actorId, targetId],
        evidence: { reason: 'repeated_same_target', count, windowDays: MOD_ABUSE.windowDays },
        action: {},
      });
    }
  }

  return results.length ? results : [noFlag('mod_abuse')].filter((r) => r.flagged);
}
