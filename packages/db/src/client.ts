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

function createDb() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set — cannot create a database client.');
  }
  // `prepare: false` is recommended for transaction-pooling poolers (Supabase pgBouncer).
  const queryClient = postgres(connectionString, { max: 10, prepare: false });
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
