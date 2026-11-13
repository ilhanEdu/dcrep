/**
 * Load test for the message ingest path.
 *
 * Drives the real `onMessageCreate` handler, behind the real ingest limiter and
 * recompute queue, with synthetic Discord messages at a stepped arrival rate.
 * It needs no Discord connection and refuses to run against anything but a
 * local database, because it writes thousands of rows.
 *
 *   DATABASE_URL=postgres://postgres@127.0.0.1:5432/dcrep_test \
 *     npx tsx apps/bot/scripts/load-ingest.ts [rates=25,50,100,200] [secondsPerStep=15]
 *
 * What it does not measure: network distance to Postgres. Against a local
 * database a round trip is well under a millisecond, so these numbers are the
 * ceiling set by the handler and the database, not by the link between them.
 */

import type { Client, Message } from 'discord.js';
import { eq } from 'drizzle-orm';
import { db, servers } from '@dcrep/db';
import { onMessageCreate } from '../src/events/messageCreate.js';
import { createIngestLimiter } from '../src/lib/ingest-limiter.js';
import { drainScoreQueue, initScoreService } from '../src/services/score-service.js';

const url = new URL(process.env.DATABASE_URL ?? 'postgres://unset');
if (!['127.0.0.1', 'localhost'].includes(url.hostname)) {
  console.error(`Refusing to load test ${url.hostname}: point DATABASE_URL at a local database.`);
  process.exit(1);
}

const rates = (process.argv[2] ?? '25,50,100,200').split(',').map(Number);
const stepSeconds = Number(process.argv[3] ?? 15);
const GUILDS = 5;
const MEMBERS_PER_GUILD = 400;
const CHANNELS = ['help', 'general', 'showcase', 'resources'];

let seq = 0n;
const snowflake = () => String(900_000_000_000_000_000n + ++seq);
const run = Date.now();

const guilds = Array.from({ length: GUILDS }, (_, g) => ({
  id: `77${run}${g}`,
  name: `load-${g}`,
  icon: null,
  ownerId: '1',
}));

function fakeMessage(): Message {
  const g = Math.floor(Math.random() * GUILDS);
  const guild = guilds[g]!;
  const m = Math.floor(Math.random() * MEMBERS_PER_GUILD);
  const ch = Math.floor(Math.random() * CHANNELS.length);
  const id = snowflake();
  // Mix of low-effort and substantive text, unique per message so the
  // duplicate detector sees realistic variety rather than one template.
  const content =
    Math.random() < 0.4
      ? `gm ${id}`
      : `Here is how I fixed it (${id}):\n1. clear the cache\n2. rerun the migration\n3. restart the worker\nDocs: https://example.com/${id}`;
  return {
    id,
    content,
    author: { bot: false, id: `55${run}${g}${m}`, username: `u${g}-${m}`, avatar: null, createdAt: new Date(0) },
    webhookId: null,
    inGuild: () => true,
    guild,
    guildId: guild.id,
    channelId: `66${run}${g}${ch}`,
    channel: { isThread: () => false, name: CHANNELS[ch] },
    mentions: { users: { size: 0 } },
    createdAt: new Date(),
    reference: null,
  } as unknown as Message;
}

const pct = (sorted: number[], p: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? 0;

async function main() {
  // Role sync and DMs need a gateway; a tier change with no cached guild skips
  // the role sync, and the DM fails into its own catch.
  initScoreService({ guilds: { cache: new Map() }, users: { fetch: async () => null } } as unknown as Client);

  // Create each guild, then mark setup complete so scoring is live.
  for (const guild of guilds) {
    const m = fakeMessage();
    await onMessageCreate({ ...m, guild, guildId: guild.id } as unknown as Message);
    await db.update(servers).set({ setupComplete: true }).where(eq(servers.discordGuildId, guild.id));
  }

  console.log('rate/s  sent  scored  shed  errors  p50ms  p95ms  p99ms  heapMB');
  for (const rate of rates) {
    let errors = 0;
    const latencies: number[] = [];
    const ingest = createIngestLimiter({
      maxConcurrent: Number(process.env.INGEST_MAX_CONCURRENT) || 50,
      maxQueued: Number(process.env.INGEST_MAX_QUEUED) || 500,
      onError: () => void errors++,
    });

    let sent = 0;
    const total = rate * stepSeconds;
    const started = Date.now();
    await new Promise<void>((done) => {
      const tick = setInterval(() => {
        // Send whatever the clock says is due, so a slow tick doesn't lower the rate.
        const due = Math.min(total, Math.floor(((Date.now() - started) / 1000) * rate));
        while (sent < due) {
          sent++;
          const message = fakeMessage();
          const t0 = performance.now();
          ingest.submit(() => onMessageCreate(message).then(() => void latencies.push(performance.now() - t0)));
        }
        if (sent >= total) {
          clearInterval(tick);
          done();
        }
      }, 10);
    });
    await ingest.drain();

    latencies.sort((a, b) => a - b);
    const heap = Math.round(process.memoryUsage().heapUsed / 1e6);
    console.log(
      [rate, sent, latencies.length, ingest.stats().shed, errors, pct(latencies, 0.5), pct(latencies, 0.95), pct(latencies, 0.99)]
        .map((n) => String(Math.round(n)).padStart(6))
        .join('  ') + `  ${String(heap).padStart(6)}`,
    );
  }

  const t0 = Date.now();
  await drainScoreQueue();
  console.log(`recompute queue drained in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
