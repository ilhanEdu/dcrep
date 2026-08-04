/**
 * dcRep Discord bot — Gateway entry point.
 *
 * Registers the intents the scoring engine needs (messages + content,
 * reactions, threads, guild members), wires event handlers, starts the score
 * service + workers, and logs in.
 */

import { Client, Events, GatewayIntentBits, Partials } from 'discord.js';
import { env } from './config.js';
import { onReady } from './events/ready.js';
import { onMessageCreate } from './events/messageCreate.js';
import { onMessageDelete } from './events/messageDelete.js';
import { onMessageUpdate } from './events/messageUpdate.js';
import { onMessageReactionAdd } from './events/messageReactionAdd.js';
import { onMessageReactionRemove } from './events/messageReactionRemove.js';
import { onThreadCreate } from './events/threadCreate.js';
import { onThreadDelete } from './events/threadDelete.js';
import { onGuildMemberAdd, onGuildMemberRemove, onGuildMemberUpdate } from './events/guildMember.js';
import { onGuildCreate } from './events/guildCreate.js';
import { onGuildBanAdd } from './events/guildBan.js';
import { onInteractionCreate } from './events/interactionCreate.js';
import { initScoreService, drainScoreQueue } from './services/score-service.js';
import { startScheduler, stopScheduler } from './workers/scheduler.js';

export const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildModeration,
  ],
  // Receive events on uncached messages/reactions.
  partials: [Partials.Message, Partials.Reaction, Partials.Channel, Partials.User],
});

client.once(Events.ClientReady, onReady);
client.on(Events.MessageCreate, onMessageCreate);
client.on(Events.MessageDelete, onMessageDelete);
client.on(Events.MessageUpdate, onMessageUpdate);
client.on(Events.MessageReactionAdd, onMessageReactionAdd);
client.on(Events.MessageReactionRemove, onMessageReactionRemove);
client.on(Events.ThreadCreate, onThreadCreate);
client.on(Events.ThreadDelete, onThreadDelete);
client.on(Events.GuildCreate, onGuildCreate);
client.on(Events.GuildBanAdd, onGuildBanAdd);
client.on(Events.GuildMemberAdd, onGuildMemberAdd);
client.on(Events.GuildMemberUpdate, onGuildMemberUpdate);
client.on(Events.GuildMemberRemove, onGuildMemberRemove);
client.on(Events.InteractionCreate, onInteractionCreate);

// Surface gateway errors without crashing (§4.15 resilience).
client.on(Events.Error, (err) => console.error('[gateway] error:', err));
client.on(Events.ShardError, (err) => console.error('[gateway] shard error:', err));

// discord.js auto-queues + retries on REST 429s; log when it happens (D18).
client.rest.on('rateLimited', (info) => {
  console.warn(`[rest] rate limited: ${info.method} ${info.route} — retry in ${info.timeToReset}ms`);
});

async function main() {
  initScoreService(client);
  await client.login(env.DISCORD_BOT_TOKEN);
  startScheduler(client);
}

async function shutdown(signal: string) {
  console.log(`[bot] ${signal} received — draining…`);
  stopScheduler();
  await drainScoreQueue();
  await client.destroy();
  process.exit(0);
}
process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));

// The bot deliberately fire-and-forgets a lot of background work (`void p.catch`
// on enqueues, notifications, anti-gaming scans). Any rejection that escapes one
// of those would otherwise terminate the process on Node >=15 and take the whole
// gateway connection with it. Log and keep serving; a genuinely broken process
// still fails its next operation loudly.
process.on('unhandledRejection', (reason) => {
  console.error('[bot] unhandled rejection (continuing):', reason);
});

// An uncaught exception leaves the process in an undefined state, so here we do
// exit — but deliberately, after flushing, so the host restarts us cleanly
// instead of the runtime killing us mid-write.
process.on('uncaughtException', (err) => {
  console.error('[bot] uncaught exception — shutting down:', err);
  void shutdown('uncaughtException').catch(() => process.exit(1));
});

main().catch((err) => {
  console.error('[bot] fatal startup error:', err);
  process.exit(1);
});
