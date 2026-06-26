/**
 * Presentation metadata for the web app: tier colors, archetype/badge labels,
 * score-component descriptors, and small formatting helpers. Pure + shared by
 * the public and dashboard views so the design stays consistent (§5.19).
 */

import { TIER_BY_NAME } from '@dcrep/shared';
import type { Archetype, Badge, Tier } from '@dcrep/shared';

/** Tier → design-system palette variable (Observer → Legend = --t1 → --t7). */
export function tierColorVar(tier: Tier): string {
  const level = TIER_BY_NAME[tier]?.level ?? 0;
  return `var(--t${level + 1})`;
}

export function tierLabel(tier: Tier): string {
  return TIER_BY_NAME[tier]?.label ?? tier;
}

/** Score-component descriptors for the Q/V/I/C breakdown. */
export const COMPONENTS = [
  { key: 'Q', name: 'Quality', weight: 35, colorVar: 'var(--accent)', desc: 'Substance, structure, originality of what you post.' },
  { key: 'V', name: 'Validation', weight: 30, colorVar: 'var(--accent-2)', desc: 'How peers and mods affirm your contributions.' },
  { key: 'I', name: 'Impact', weight: 20, colorVar: 'var(--good)', desc: 'Lasting usefulness — bookmarks, solved threads, references.' },
  { key: 'C', name: 'Consistency', weight: 15, colorVar: 'var(--warn)', desc: 'Showing up with quality over a rolling 30 days.' },
] as const;

export type ComponentKey = (typeof COMPONENTS)[number]['key'];

export const ARCHETYPE_META: Record<Archetype, { label: string; desc: string }> = {
  helper: { label: 'Helper', desc: 'Answers questions and unblocks people in help channels.' },
  researcher: { label: 'Researcher', desc: 'Shares deep, well-sourced findings and analysis.' },
  builder: { label: 'Builder', desc: 'Ships projects and shows their work in showcase.' },
  curator: { label: 'Curator', desc: 'Surfaces the best resources and keeps them organized.' },
  mentor: { label: 'Mentor', desc: 'Guides newer members with patient, high-value feedback.' },
  connector: { label: 'Connector', desc: 'Sparks discussion and links the right people together.' },
  anchor: { label: 'Anchor', desc: 'A steady, reliable presence the community leans on.' },
};

export const BADGE_META: Record<Badge, { label: string; glyph: string }> = {
  first_blood: { label: 'First Blood', glyph: 'FB' },
  problem_solver: { label: 'Problem Solver', glyph: 'PS' },
  community_pillar: { label: 'Community Pillar', glyph: 'CP' },
  streak_master: { label: 'Streak Master', glyph: 'SM' },
  highly_endorsed: { label: 'Highly Endorsed', glyph: 'HE' },
  thread_starter: { label: 'Thread Starter', glyph: 'TS' },
  knowledge_base: { label: 'Knowledge Base', glyph: 'KB' },
  comeback: { label: 'Comeback', glyph: 'CB' },
};

/** Color for a contribution type label. */
export function contributionTypeColor(type: string): string {
  switch (type) {
    case 'help_answer':
      return 'var(--good)';
    case 'guide':
    case 'resource':
      return 'var(--accent-2)';
    case 'code_share':
      return 'var(--t6)';
    default:
      return 'var(--text-3)';
  }
}

export function contributionTypeLabel(type: string): string {
  return type.replace(/_/g, ' ');
}

export const FLAG_META: Record<string, { label: string; color: string }> = {
  reaction_trading: { label: 'Reaction trading', color: 'var(--warn)' },
  endorsement_ring: { label: 'Endorsement ring', color: 'var(--bad)' },
  sybil: { label: 'Sybil cluster', color: 'var(--bad)' },
  spam_burst: { label: 'Spam burst', color: 'var(--warn)' },
  content_duplication: { label: 'Content duplication', color: 'var(--warn)' },
  channel_flooding: { label: 'Channel flooding', color: 'var(--warn)' },
  mod_abuse: { label: 'Mod abuse', color: 'var(--bad)' },
  fake_helpful: { label: 'Fake-helpful reply', color: 'var(--warn)' },
};

export function flagMeta(type: string) {
  return FLAG_META[type] ?? { label: type, color: 'var(--text-3)' };
}

export const AUDIT_LABELS: Record<string, string> = {
  config_change: 'Config changed',
  manual_penalty: 'Manual penalty',
  penalty_reversed: 'Penalty reversed',
  flag_confirmed: 'Flag confirmed',
  flag_dismissed: 'Flag dismissed',
  mod_endorse: 'Mod endorsement',
  score_reset: 'Score reset',
  member_removed: 'Member removed',
  plan_changed: 'Plan changed',
  role_mapping_changed: 'Role mapping changed',
};

// ── Small formatters ──────────────────────────────────────────

/** Up-to-2-char initials from a username. */
export function initials(name: string): string {
  const parts = name.trim().split(/[\s_.-]+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[1]![0]!).toUpperCase();
}

/**
 * Discord CDN avatar URL from a user id + avatar hash, or null if the member
 * has no custom avatar (caller falls back to initials). Animated avatars
 * (hash prefixed `a_`) are served as gif.
 */
export function avatarUrl(discordUserId: string, avatar: string | null | undefined, size = 64): string | null {
  if (!avatar) return null;
  const ext = avatar.startsWith('a_') ? 'gif' : 'png';
  // Discord's CDN only serves power-of-2 sizes (16–4096); snap up to the nearest.
  const valid = [16, 32, 64, 128, 256, 512, 1024];
  const snapped = valid.find((v) => v >= size) ?? 1024;
  return `https://cdn.discordapp.com/avatars/${discordUserId}/${avatar}.${ext}?size=${snapped}`;
}

/** Deterministic avatar gradient from a string id. */
export function avatarStyle(seed: string): { background: string; color: string } {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) % 360;
  return {
    background: `linear-gradient(135deg, hsl(${h} 55% 42%), hsl(${(h + 40) % 360} 55% 32%))`,
    color: '#fff',
  };
}

export function relativeTime(date: Date): string {
  const diff = Date.now() - date.getTime();
  const day = 86_400_000;
  if (diff < day) return 'today';
  const days = Math.floor(diff / day);
  if (days < 30) return `${days}d ago`;
  if (days < 365) return `${Math.floor(days / 30)}mo ago`;
  return `${Math.floor(days / 365)}y ago`;
}
