/**
 * Event: guildCreate — dcRep was added to a server. Register the server row so
 * it appears in the admin/setup flow, and post a one-time message telling the
 * admins how to finish setup (scoring is paused until they do — §16 #11). The
 * 30-day history backfill runs *after* setup completes (see runBackfillPoll).
 */

import { EmbedBuilder, PermissionsBitField, type Guild, type GuildTextBasedChannel } from 'discord.js';
import { db, getPlatformStats, isGuildBlocked, resolveServer } from '@dcrep/db';
import { sendAdminAlert, ALERT_COLORS } from '@dcrep/shared';
import { guildInput } from '../lib/discord-map.js';
import { isServerApproved } from '../lib/waitlist.js';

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

    // Closed-beta gate: if the server isn't approved yet, greet them and stay
    // dormant (scoring stays paused until approval) instead of prompting setup.
    const waitlisted = !isServerApproved(server);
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
            'dcRep scores members on the **quality** of what they contribute — not how much they post.',
            '',
            '**One step to start:** an admin needs to finish the quick setup wizard. Until then, scoring is paused.',
            '',
            `▶️ **Finish setup:** ${APP_URL}/setup/${server.id}`,
            '',
            'After setup, dcRep seeds everyone’s starting score from the last 30 days and begins tracking automatically.',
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
