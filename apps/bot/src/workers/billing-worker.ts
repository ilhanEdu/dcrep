/**
 * Billing-adjacent maintenance:
 *  - downgrade servers whose paid (crypto) plan has expired, and
 *  - enforce the platform blocklist by leaving any guild an admin has blocked.
 */

import type { Client } from 'discord.js';
import { db, expiredPaidServers, listBlockedServers, upsertSubscription } from '@dcrep/db';

/** Downgrade expired paid plans back to free (crypto plans don't auto-renew). */
export async function runExpiryDowngrade(): Promise<string> {
  const ids = await expiredPaidServers(db);
  for (const serverId of ids) {
    await upsertSubscription(db, {
      serverId,
      plan: 'free',
      status: 'canceled',
      currentPeriodEnd: null,
    });
  }
  return `downgraded ${ids.length} expired plan(s)`;
}

/** Leave any guild that has been blocked for rule violations. */
export async function enforceBlocks(client: Client): Promise<string> {
  const blocked = await listBlockedServers(db);
  let left = 0;
  for (const s of blocked) {
    const guild = client.guilds.cache.get(s.discordGuildId);
    if (guild) {
      await guild.leave().catch(() => {});
      left += 1;
      console.log(`[block] left blocked guild ${guild.name} (${guild.id})`);
    }
  }
  return `enforced blocklist; left ${left}`;
}
