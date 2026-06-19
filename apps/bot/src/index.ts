/**
 * dcRep Discord bot — Gateway entry point.
 *
 * Registers the intents the scoring engine needs (messages + content,
 * reactions, threads, guild members), wires event handlers, and logs in.
 * Event handlers enqueue work; workers (Phase 4) consume the queue for async
 * score computation.
 */

import { Client, Events, GatewayIntentBits, Partials } from 'discord.js';
import { env } from './config.js';
import { onMessageCreate } from './events/messageCreate.js';
import { onReady } from './events/ready.js';

export const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.GuildMembers,
  ],
  // Needed to receive reaction events on messages not in the cache.
  partials: [Partials.Message, Partials.Reaction, Partials.Channel],
});

client.once(Events.ClientReady, onReady);
client.on(Events.MessageCreate, onMessageCreate);

// TODO (Phase 4): messageDelete, messageUpdate, messageReactionAdd/Remove,
// threadCreate, threadMembersUpdate, guildMember add/remove/update, interactions.

async function main() {
  await client.login(env.DISCORD_BOT_TOKEN);
}

main().catch((err) => {
  console.error('[bot] fatal startup error:', err);
  process.exit(1);
});
