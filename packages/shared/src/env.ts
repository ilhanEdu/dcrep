/**
 * dcRep — environment variable validation.
 *
 * Each app calls the loader it needs. Validation is lazy so that pure packages
 * (scoring, anti-gaming) never require env vars to run their tests.
 */

import { z } from 'zod';

const botSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().url(),
  // Optional until the Redis-backed queue worker is wired up (Phase 4.12).
  REDIS_URL: z.string().url().optional(),
  DISCORD_BOT_TOKEN: z.string().min(1),
  DISCORD_CLIENT_ID: z.string().min(1),
});

const webSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url().optional(),
  DISCORD_CLIENT_ID: z.string().min(1),
  DISCORD_CLIENT_SECRET: z.string().min(1),
  NEXTAUTH_SECRET: z.string().min(1),
  NEXTAUTH_URL: z.string().url(),
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
});

export type BotEnv = z.infer<typeof botSchema>;
export type WebEnv = z.infer<typeof webSchema>;

function parse<S extends z.ZodTypeAny>(schema: S, source: NodeJS.ProcessEnv): z.infer<S> {
  const result = schema.safeParse(source);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  return result.data;
}

export const loadBotEnv = (source: NodeJS.ProcessEnv = process.env): BotEnv =>
  parse(botSchema, source);

export const loadWebEnv = (source: NodeJS.ProcessEnv = process.env): WebEnv =>
  parse(webSchema, source);
