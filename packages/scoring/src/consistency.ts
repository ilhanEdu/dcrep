/**
 * Consistency component (C) — 15% of the base score.
 *
 * Rolling 30-day window. Each day gets a binary "quality flag" (did the member
 * make at least one contribution scoring >= threshold that day?). Score rewards
 * the number of active days plus streak bonuses, with single-day recovery grace
 * and vacation awareness (vacation days never break a streak).
 */

import { clamp, dayKey, round } from '@dcrep/shared';
import { CONSISTENCY } from './constants.js';

export interface ConsistencyInput {
  /** Day keys (YYYY-MM-DD, UTC) on which a qualifying contribution was made. */
  activeDayKeys: string[];
  /** Day keys the member was on vacation (neutral — never break a streak). */
  vacationDayKeys?: string[];
  /** Window end (today); defaults to now. */
  now?: Date;
  windowDays?: number;
}

export interface ConsistencyResult {
  score: number;
  activeDays: number;
  currentStreak: number;
  longestStreak: number;
}

/** Build the ordered list of day keys for the rolling window (oldest → newest). */
function windowDayKeys(now: Date, windowDays: number): string[] {
  const keys: string[] = [];
  for (let i = windowDays - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86_400_000);
    keys.push(dayKey(d));
  }
  return keys;
}

export function computeConsistency(input: ConsistencyInput): ConsistencyResult {
  const now = input.now ?? new Date();
  const windowDays = input.windowDays ?? CONSISTENCY.windowDays;
  const active = new Set(input.activeDayKeys);
  const vacation = new Set(input.vacationDayKeys ?? []);
  const days = windowDayKeys(now, windowDays);

  const activeDays = days.filter((k) => active.has(k)).length;

  // Streak walk with single-day recovery grace and vacation skipping.
  let longest = 0;
  let run = 0;
  let graceUsed = false;
  const streakAt: number[] = [];
  for (const k of days) {
    if (active.has(k)) {
      run += 1;
      graceUsed = false;
    } else if (vacation.has(k)) {
      // vacation day: neither extends nor breaks the streak
    } else if (!graceUsed && run > 0) {
      // first missed day after activity — recovery grace keeps the streak alive
      graceUsed = true;
    } else {
      run = 0;
      graceUsed = false;
    }
    longest = Math.max(longest, run);
    streakAt.push(run);
  }
  const currentStreak = streakAt[streakAt.length - 1] ?? 0;

  // Base score from active-day density.
  let score = activeDays * CONSISTENCY.perActiveDayBase;

  // Streak bonus — highest qualifying tier for the current streak.
  let bonus = 0;
  for (const t of CONSISTENCY.streakBonuses) {
    if (currentStreak >= t.minStreak) bonus = Math.max(bonus, t.bonus);
  }
  score += bonus;

  return {
    score: round(clamp(score, 0, 100)),
    activeDays,
    currentStreak,
    longestStreak: longest,
  };
}
