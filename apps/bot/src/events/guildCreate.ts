/**
 * Event: guildCreate — dcRep was added to a server. Register the server row so
 * it appears in the admin/setup flow, and post a one-time message telling the
 * admins how to finish setup (scoring is paused until they do — §16 #11). The
 * 30-day history backfill runs *after* setup completes (see runBackfillPoll).
 */

import { EmbedBuilder, PermissionsBitField, type Guild, type GuildTextBasedChannel } from 'discord.js';
import {
  db,
  getPlatformStats,
  isGuildBlocked,
  resolveServer,
  setServerWaitlistApproved,
  trackFunnelEvent,
} from '@dcrep/db';
import { sendAdminAlert, ALERT_COLORS } from '@dcrep/shared';
import { guildInput } from '../lib/discord-map.js';
import { autoApproveMaxMembers, isServerApproved, waitlistMode } from '../lib/waitlist.js';

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'https://dcrep.xyz';

/** First channel where the bot can post — prefer the server's system channel. */
function firstPostableChannel(guild: Guild): GuildTextBasedChannel | null {
  const me = guild.members.me;
  if (!me) return null;
  const canSend = (c: GuildTextBasedChannel): boolean =>
    c.permissionsFor(me)?.has([
      PermissionsBitField.Flags.ViewChannel,
      PermissionsBitField.Flags.SendMessages,
    ]) ?? false;

  if (guild.systemChannel && canSend(guild.systemChannel)) return guild.systemChannel;
  const text = [...guild.channels.cache.values()].filter(
    (c): c is GuildTextBasedChannel => c.isTextBased() && !c.isThread(),
  );
  return text.find(canSend) ?? null;
}

export async function onGuildCreate(guild: Guild): Promise<void> {
  try {
    // Refuse re-invites for servers blocked for rule violations.
    const { blocked, reason } = await isGuildBlocked(db, guild.id);
    if (blocked) {
      console.log(`[guild] ${guild.id} is blocked${reason ? ` (${reason})` : ''} — leaving`);
      await guild.leave().catch(() => {});
      return;
    }

    const server = await resolveServer(db, guildInput(guild));
    void trackFunnelEvent(db, 'server_registered', server.id, {
      guildId: guild.id,
      memberCount: guild.memberCount ?? null,
    });

    // Closed-beta gate — but small servers skip the queue: anyone must be able
    // to install and try the product without waiting on a manual approval.
    let waitlisted = !isServerApproved(server);
    const cap = autoApproveMaxMembers();
    if (waitlisted && waitlistMode() && cap > 0 && (guild.memberCount ?? Infinity) <= cap) {
      await setServerWaitlistApproved(db, server.id, true);
      waitlisted = false;
      void trackFunnelEvent(db, 'server_approved', server.id, { auto: true, cap });
      console.log(`[guild] auto-approved ${guild.name} (${guild.id}) — ${guild.memberCount} members ≤ ${cap}`);
    }
    console.log(
      `[guild] joined ${guild.name} (${guild.id}) — ${waitlisted ? 'waitlisted (not approved)' : 'awaiting setup'}`,
    );

    // Ping the operator's Discord that a new server installed the bot.
    void getPlatformStats(db)
      .then((s) =>
        sendAdminAlert({
          title: '🤖 New server added dcRep',
          color: waitlisted ? ALERT_COLORS.warn : ALERT_COLORS.success,
          fields: [
            { name: 'Server', value: guild.name },
            { name: 'Members', value: String(guild.memberCount ?? '—') },
            { name: 'Status', value: waitlisted ? 'waitlisted (needs approval)' : 'approved' },
            {
              name: '📊 Platform snapshot',
              value: `Servers **${s.servers.total}** · live **${s.servers.approved}** · members **${s.members.memberships}** · waitlist pending **${s.waitlist.pending}**`,
              inline: false,
            },
          ],
          footer: waitlisted ? 'Approve in /admin → Servers' : 'dcRep',
        }),
      )
      .catch((err) => console.error('[guild] admin alert failed:', err));

    const embed = new EmbedBuilder().setColor(0x5865f2).setTitle('👋 Thanks for adding dcRep!');
    if (waitlisted) {
      embed
        .setDescription(
          [
            'dcRep is in **private early access** right now while we polish it with a small group of communities.',
            '',
            'Your server is on the waitlist — the bot is installed and waiting. As soon as we activate you, scoring and your dashboard turn on automatically. No need to re-add anything.',
            '',
            `▶️ **Request access / check status:** ${APP_URL}/waitlist`,
          ].join('\n'),
        )
        .setFooter({ text: `Questions? ${APP_URL}/docs` });
    } else {
      embed
        .setDescription(
          [
            '**See who actually carries this community — in minutes.** After a 2-minute setup, dcRep replays the last **90 days** of history and shows your real top contributors, ranked by the quality of what they post, not how much.',
            '',
            `▶️ **Finish setup:** ${APP_URL}/setup/${server.id}`,
            '',
            'Scoring is paused until an admin completes setup. From then on, dcRep tracks quality automatically — no commands needed.',
            '',
            `🔒 *dcRep analyzes public messages to score contribution quality. Members can opt out anytime with \`/preferences\`. Details: ${APP_URL}/docs/privacy*`,
          ].join('\n'),
        )
        .setFooter({ text: `Requires Manage Server. Docs: ${APP_URL}/docs` });
    }

    const channel = firstPostableChannel(guild);
    if (channel) {
      await channel.send({ embeds: [embed] }).catch(() => {});
    } else {
      console.warn(`[guild] no postable channel in ${guild.id} — could not post setup prompt`);
    }
  } catch (err) {
    console.error(`[guild] register failed for ${guild.id}:`, err);
  }
}
