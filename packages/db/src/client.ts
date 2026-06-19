/**
 * Database client. A single pooled `postgres` connection wrapped by Drizzle.
 * Apps import { db } from '@dcrep/db'.
 */

import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema/index.js';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL is not set — cannot create a database client.');
}

// `prepare: false` is recommended for transaction-pooling poolers (e.g. Supabase pgBouncer).
const queryClient = postgres(connectionString, { max: 10, prepare: false });

export const db = drizzle(queryClient, { schema });
export { schema };
export type Database = typeof db;
