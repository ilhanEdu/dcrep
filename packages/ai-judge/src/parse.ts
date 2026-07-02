/**
 * Verdict parsing — clamps whatever the model returns into a safe JudgeVerdict.
 * Structured outputs make malformed JSON unlikely, but the parser never trusts
 * that: bad shape → null (caller falls back to the heuristic score).
 */

import type { JudgeVerdict } from './types.js';

const MAX_REASON = 300;

export function parseVerdict(raw: string): JudgeVerdict | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    // Model wrapped the JSON in prose/fences — salvage the first object literal.
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      parsed = JSON.parse(match[0]);
    } catch {
      return null;
    }
  }

  if (typeof parsed !== 'object' || parsed === null) return null;
  const obj = parsed as Record<string, unknown>;

  const scoreRaw = Number(obj.score);
  if (!Number.isFinite(scoreRaw)) return null;
  const score = Math.min(100, Math.max(0, Math.round(scoreRaw)));

  const reason =
    typeof obj.reason === 'string' && obj.reason.trim()
      ? obj.reason.trim().slice(0, MAX_REASON)
      : 'No reason given.';

  return { score, reason };
}
