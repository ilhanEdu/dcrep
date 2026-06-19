import type { FlagType } from '@dcrep/shared';

/** Outcome of a detection pass. `flagged: false` results carry no evidence. */
export interface DetectionResult {
  flagged: boolean;
  flagType: FlagType;
  /** Members implicated (Discord user ids / server-member ids). */
  involvedMemberIds: string[];
  /** Structured evidence persisted to `anti_gaming_flags.evidence`. */
  evidence: Record<string, unknown>;
  /**
   * Recommended automatic action. The bot applies these immediately; a mod can
   * later confirm/dismiss the flag from the dashboard.
   */
  action: DetectionAction;
}

export interface DetectionAction {
  /** Multiply affected signal weights by this (e.g. 0.1, 0). undefined = none. */
  weightMultiplier?: number;
  /** Penalty points to subtract from the final score. undefined = none. */
  penaltyPoints?: number;
  /** Cooldown to apply (hours) before the signal type counts again. */
  cooldownHours?: number;
}

export const noFlag = (flagType: FlagType): DetectionResult => ({
  flagged: false,
  flagType,
  involvedMemberIds: [],
  evidence: {},
  action: {},
});
