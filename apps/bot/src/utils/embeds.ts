/**
 * Discord embed builders — consistent styling for profile, leaderboard, and
 * score-summary outputs.
 */

import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } from 'discord.js';
import { TIER_BY_NAME, type Tier } from '@dcrep/shared';
import { nextTier } from '@dcrep/scoring';
import type { LeaderboardRow, MemberProfile } from '@dcrep/db';

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'https://dcrep.xyz';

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

/**
 * Rep card — the shareable in-Discord profile. Tier-colored, progress bar to
 * the next tier, compact Q/V/I/C strip, and a link button to the public web
 * profile. This is the thing members screenshot and other admins ask about.
 */
export function repCard(
  profile: MemberProfile,
  rank?: { rank: number; of: number },
): { embed: EmbedBuilder; components: ActionRowBuilder<ButtonBuilder>[] } {
  const def = TIER_BY_NAME[profile.tier];
  const { next, pointsTo } = nextTier(profile.score);
  const latest = profile.history[profile.history.length - 1];

  const progress = next
    ? tierProgressBar(profile.score, def.minScore, next.minScore)
    : `${'▰'.repeat(14)}  Max tier 🏆`;

  const lines = [`# ${profile.score} / 1000`];
  if (rank) lines.push(`**#${rank.rank}** of ${rank.of} ranked members`);
  lines.push('', next ? `${progress}\n**${pointsTo} pts** to **${next.label}**` : progress);
  if (latest) {
    lines.push(
      '',
      [
        `🧠 Quality **${Math.round(latest.q)}**`,
        `🤝 Value **${Math.round(latest.v)}**`,
        `💥 Impact **${Math.round(latest.i)}**`,
        `📈 Consistency **${Math.round(latest.c)}**`,
      ].join(' · '),
    );
  }

  const embed = new EmbedBuilder()
    .setColor(tierColor(profile.tier))
    .setAuthor({
      name: `${profile.username} · ${def.label}`,
      iconURL: profile.avatar ? avatarUrl(profile.discordUserId, profile.avatar) : undefined,
    })
    .setDescription(lines.join('\n'));

  const extras: string[] = [];
  if (profile.primaryArchetype) {
    const emoji = ARCHETYPE_EMOJI[profile.primaryArchetype] ?? '';
    extras.push(`${emoji} ${cap(profile.primaryArchetype)}`);
  }
  if (profile.badges.length) extras.push(profile.badges.map(cap).join(' · '));
  if (extras.length) embed.addFields({ name: '​', value: extras.join('\n'), inline: false });

  if (profile.avatar) embed.setThumbnail(avatarUrl(profile.discordUserId, profile.avatar));
  embed.setFooter({
    text: profile.optedOut
      ? 'This member has opted out of public reputation.'
      : 'dcRep · reputation that rewards quality',
  });

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setStyle(ButtonStyle.Link)
      .setLabel('Full profile & history')
      .setURL(`${APP_URL}/u/${profile.discordUserId}`),
  );

  return { embed, components: profile.optedOut ? [] : [row] };
}

/** Back-compat: plain embed form of the rep card. */
export function profileEmbed(profile: MemberProfile, rank?: { rank: number; of: number }): EmbedBuilder {
  return repCard(profile, rank).embed;
}

function tierProgressBar(score: number, tierMin: number, nextMin: number): string {
  const span = Math.max(1, nextMin - tierMin);
  const frac = Math.min(1, Math.max(0, (score - tierMin) / span));
  const filled = Math.round(frac * 14);
  return `${'▰'.repeat(filled)}${'▱'.repeat(14 - filled)}`;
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
  // Clamped, not trusted: `String.repeat` throws RangeError on a negative
  // count, so an out-of-range input here would take down the whole command
  // rather than draw a slightly wrong bar.
  const clamped = Math.min(100, Math.max(0, value0to100 || 0));
  const filled = Math.round((clamped / 100) * 12);
  return `${'█'.repeat(filled)}${'░'.repeat(12 - filled)}  ${Math.round(clamped)}/100`;
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ');
const avatarUrl = (userId: string, hash: string) =>
  `https://cdn.discordapp.com/avatars/${userId}/${hash}.png`;
