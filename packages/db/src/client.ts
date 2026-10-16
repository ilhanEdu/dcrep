/**
 * Database client. A single pooled `postgres` connection wrapped by Drizzle.
 * Apps import { db } from '@dcrep/db'.
 *
 * The connection is created lazily on first use (not at import) so that
 * importing this package — e.g. during a Next.js build that only touches type
 * information or static pages — doesn't require DATABASE_URL or open a socket.
 */

import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema/index';

/**
 * Pool size depends on how many copies of this process can exist at once.
 *
 * A long-lived server (the bot, `next start`, a container) is one process, so a
 * real pool is what you want. Lambda is the opposite: every concurrent
 * execution environment is its own process with its own pool, so `max` is
 * multiplied by the concurrency rather than shared across it. At max:10 and 20
 * concurrent invocations that's 200 connections — well past what Supabase will
 * hand out, and the failure mode is the whole site 500ing at exactly the moment
 * traffic arrives. One connection per environment is the correct setting there;
 * concurrency is what scales, not the pool.
 */
function poolSize(): number {
  return process.env.AWS_LAMBDA_FUNCTION_NAME ? 1 : 10;
}

function createDb() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set — cannot create a database client.');
  }
  // `prepare: false` is required for transaction-pooling poolers (Supabase
  // pgBouncer on port 6543), which is also what serverless should point at:
  // the pooler holds the real Postgres connections so short-lived callers
  // don't each need one.
  const queryClient = postgres(connectionString, { max: poolSize(), prepare: false });
  return drizzle(queryClient, { schema });
}

export type Database = ReturnType<typeof createDb>;

/**
 * Anything that can run queries: the pooled client, or an open transaction.
 *
 * Query helpers take this rather than `Database` so the same helper composes
 * inside `db.transaction(...)` — required wherever two writes must both land
 * or neither (e.g. settling a payment and granting the plan it paid for).
 */
export type Executor = Database | Parameters<Parameters<Database['transaction']>[0]>[0];

let instance: Database | null = null;
function resolve(): Database {
  return (instance ??= createDb());
}

/** Lazily-initialized Drizzle client; connects on first property access. */
export const db = new Proxy({} as Database, {
  get(_target, prop, receiver) {
    const value = Reflect.get(resolve() as object, prop, receiver);
    return typeof value === 'function' ? value.bind(resolve()) : value;
  },
});

export { schema };
