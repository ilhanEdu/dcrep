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
import { onMessageDeleteBulk } from './events/messageDeleteBulk.js';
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
import { drainJudgeQueue } from './services/ai-judge-service.js';
import { createIngestLimiter } from './lib/ingest-limiter.js';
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

/**
 * Backpressure for the two high-volume handlers.
 *
 * Everything else on this list is rare (a member joins, a thread is deleted) or
 * user-initiated and already rate-limited by Discord. Messages and reactions are
 * the ones that arrive at whatever rate the community produces them, and each
 * costs a string of database round trips — so they are the pair that needs a
 * ceiling. See `createIngestLimiter` for why the ceiling sheds rather than
 * queues without bound.
 */
const INGEST_CONCURRENCY = Number(process.env.INGEST_MAX_CONCURRENT) || 50;
const INGEST_QUEUE = Number(process.env.INGEST_MAX_QUEUED) || 500;

export const ingest = createIngestLimiter({
  maxConcurrent: INGEST_CONCURRENCY,
  maxQueued: INGEST_QUEUE,
  onError: (err) => console.error('[ingest] handler failed:', err),
  onShed: (total) => {
    // Loud, but not once per message — a shedding bot is already busy.
    if (total === 1 || total % 100 === 0) {
      console.error(
        `[ingest] SHEDDING — over capacity (${INGEST_CONCURRENCY} in flight, ` +
          `${INGEST_QUEUE} queued); ${total} event(s) dropped unscored so far`,
      );
    }
  },
});

client.once(Events.ClientReady, onReady);
client.on(Events.MessageCreate, (m) => void ingest.submit(() => onMessageCreate(m)));
client.on(Events.MessageDelete, onMessageDelete);
client.on(Events.MessageBulkDelete, onMessageDeleteBulk);
client.on(Events.MessageUpdate, onMessageUpdate);
client.on(Events.MessageReactionAdd, (r, u) =>
  void ingest.submit(() => onMessageReactionAdd(r, u)),
);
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
  startScheduler(client, ingest);
}

/**
 * Container hosts send SIGTERM and then SIGKILL a fixed time later, so a drain
 * that outlives that budget is not a graceful shutdown — it is the same hard
 * kill with the exit code hidden. Bound the wait and exit deliberately.
 */
const DRAIN_TIMEOUT_MS = Number(process.env.SHUTDOWN_DRAIN_TIMEOUT_MS) || 15_000;

let shuttingDown = false;

async function shutdown(signal: string) {
  // A second SIGTERM (or an uncaught exception during the drain) must not start
  // a second drain and race the first one to process.exit.
  if (shuttingDown) return;
  shuttingDown = true;

  console.log(`[bot] ${signal} received — draining…`);
  stopScheduler();

  // Order matters: finish the handlers already accepted before draining the
  // queues they feed, or the recompute queue drains and then those handlers
  // enqueue more work into a queue nobody is going to drain again.
  const drained = await Promise.race([
    ingest
      .drain()
      .then(() => Promise.allSettled([drainScoreQueue(), drainJudgeQueue()]))
      .then(() => true),
    new Promise<false>((resolve) => setTimeout(() => resolve(false), DRAIN_TIMEOUT_MS)),
  ]);
  if (!drained) {
    console.warn(`[bot] drain exceeded ${DRAIN_TIMEOUT_MS}ms — exiting with work still queued`);
  }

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
