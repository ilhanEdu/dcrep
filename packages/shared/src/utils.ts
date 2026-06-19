/**
 * dcRep — shared pure utilities (no side effects, fully unit-testable).
 */

import { createHash } from 'node:crypto';
import { SCORE_MAX, SCORE_MIN } from './constants.js';

/** Clamp a number into [min, max]. */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Clamp into the valid final-score range [0, 1000]. */
export function clampScore(value: number): number {
  return clamp(Math.round(value), SCORE_MIN, SCORE_MAX);
}

/** Round to a fixed number of decimal places. */
export function round(value: number, decimals = 2): number {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}

/**
 * Stable content hash for duplicate detection. Normalizes whitespace and case
 * so trivial edits ("Hello   world" vs "hello world") collide.
 */
export function contentHash(content: string): string {
  const normalized = content.toLowerCase().replace(/\s+/g, ' ').trim();
  return createHash('sha256').update(normalized).digest('hex');
}

/** Tokenize text into lowercase word tokens for similarity comparison. */
export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * Cosine similarity over term-frequency vectors of two strings.
 * Returns 0–1. Used by content-duplication detection.
 */
export function cosineSimilarity(a: string, b: string): number {
  const ta = tokenize(a);
  const tb = tokenize(b);
  if (ta.length === 0 || tb.length === 0) return 0;

  const tf = (tokens: string[]): Map<string, number> => {
    const m = new Map<string, number>();
    for (const t of tokens) m.set(t, (m.get(t) ?? 0) + 1);
    return m;
  };
  const va = tf(ta);
  const vb = tf(tb);

  let dot = 0;
  for (const [term, count] of va) {
    const other = vb.get(term);
    if (other) dot += count * other;
  }
  const mag = (m: Map<string, number>): number =>
    Math.sqrt([...m.values()].reduce((s, n) => s + n * n, 0));
  const denom = mag(va) * mag(vb);
  return denom === 0 ? 0 : dot / denom;
}

/** Whole days between two dates (a - b), floored. */
export function daysBetween(a: Date, b: Date): number {
  return Math.floor((a.getTime() - b.getTime()) / 86_400_000);
}

/** ISO date (YYYY-MM-DD) in UTC — used as the consistency day key. */
export function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Pick a deterministic subset average (avoids NaN on empty arrays). */
export function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((s, n) => s + n, 0) / values.length;
}
