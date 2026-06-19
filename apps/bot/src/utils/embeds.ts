/**
 * Discord embed builders — consistent styling for profile, leaderboard, and
 * score-summary outputs.
 */

import { EmbedBuilder } from 'discord.js';
import { TIER_BY_NAME, type Tier } from '@dcrep/shared';
import { nextTier } from '@dcrep/scoring';
import type { LeaderboardRow, MemberProfile } from '@dcrep/db';

const tierColor = (tier: Tier): number =>
  parseInt(TIER_BY_NAME[tier].color.replace('#', ''), 16);

const ARCHETYPE_EMOJI: Record<string, string> = {
  helper: '🤝',
  researcher: '🔬',
  builder: '🔨',
  curator: '📚',
  mentor: '🧭',
  connector: '🔗',
  anchor: '⚓',
};

export function profileEmbed(profile: MemberProfile, rank?: { rank: number; of: number }): EmbedBuilder {
  const def = TIER_BY_NAME[profile.tier];
  const { next, pointsTo } = nextTier(profile.score);

  const embed = new EmbedBuilder()
    .setColor(tierColor(profile.tier))
    .setAuthor({ name: profile.username })
    .setTitle(`${def.label} · ${profile.score} / 1000`)
    .addFields(
      { name: 'Tier', value: def.label, inline: true },
      { name: 'Rank', value: rank ? `#${rank.rank} of ${rank.of}` : '—', inline: true },
      {
        name: 'Next tier',
        value: next ? `${pointsTo} pts → ${next.label}` : 'Max tier 🏆',
        inline: true,
      },
    );

  if (profile.primaryArchetype) {
    const emoji = ARCHETYPE_EMOJI[profile.primaryArchetype] ?? '';
    embed.addFields({
      name: 'Archetype',
      value: `${emoji} ${cap(profile.primaryArchetype)}`,
      inline: false,
    });
  }
  if (profile.badges.length) {
    embed.addFields({ name: 'Badges', value: profile.badges.map(cap).join(' · '), inline: false });
  }
  if (profile.optedOut) embed.setFooter({ text: 'This member has opted out of public reputation.' });
  if (profile.avatar) embed.setThumbnail(avatarUrl(profile.discordUserId, profile.avatar));

  return embed;
}

export function scoreBreakdownEmbed(b: {
  username: string;
  tier: Tier;
  score: number;
  q: number;
  v: number;
  i: number;
  c: number;
}): EmbedBuilder {
  return new EmbedBuilder()
    .setColor(tierColor(b.tier))
    .setTitle(`Reputation breakdown · ${b.username}`)
    .setDescription(`**${b.score} / 1000** — ${TIER_BY_NAME[b.tier].label}`)
    .addFields(
      { name: 'Quality (35%)', value: bar(b.q), inline: false },
      { name: 'Validation (30%)', value: bar(b.v), inline: false },
      { name: 'Impact (20%)', value: bar(b.i), inline: false },
      { name: 'Consistency (15%)', value: bar(b.c), inline: false },
    );
}

export function leaderboardEmbed(
  title: string,
  rows: LeaderboardRow[],
): EmbedBuilder {
  const medal = (r: number) => (r === 1 ? '🥇' : r === 2 ? '🥈' : r === 3 ? '🥉' : `\`#${r}\``);
  const body =
    rows.length === 0
      ? '_No ranked members yet._'
      : rows
          .map((r) => `${medal(r.rank)} **${r.username}** — ${r.score} · ${TIER_BY_NAME[r.tier].label}`)
          .join('\n');
  return new EmbedBuilder().setColor(0x5865f2).setTitle(title).setDescription(body);
}

export function tierChangeEmbed(username: string, from: Tier, to: Tier, score: number): EmbedBuilder {
  const up = TIER_BY_NAME[to].level > TIER_BY_NAME[from].level;
  return new EmbedBuilder()
    .setColor(tierColor(to))
    .setTitle(up ? '⬆️ Tier up!' : '⬇️ Tier change')
    .setDescription(
      `**${username}** moved from **${TIER_BY_NAME[from].label}** to **${TIER_BY_NAME[to].label}** (${score} / 1000).`,
    );
}

// ── helpers ──────────────────────────────────────────────────
function bar(value0to100: number): string {
  const filled = Math.round((value0to100 / 100) * 12);
  return `${'█'.repeat(filled)}${'░'.repeat(12 - filled)}  ${Math.round(value0to100)}/100`;
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ');
const avatarUrl = (userId: string, hash: string) =>
  `https://cdn.discordapp.com/avatars/${userId}/${hash}.png`;
