/**
 * Error capture + structured logging for the web app (§7.9).
 *
 * Errors go to the structured logger always, and to Sentry when SENTRY_DSN is
 * set. The Sentry SDK is loaded through an optional dynamic import rather than a
 * hard dependency: an observability layer must never be the reason a deploy
 * fails to build, and the app has to stay runnable with no DSN configured.
 */

import { createLogger } from '@dcrep/shared';

const log = createLogger('web');

type SentryLike = {
  captureException: (e: unknown, hint?: { extra?: Record<string, unknown> }) => void;
  init?: (opts: Record<string, unknown>) => void;
};

let sentry: SentryLike | null = null;
let sentryTried = false;

async function loadSentry(): Promise<SentryLike | null> {
  if (sentryTried) return sentry;
  sentryTried = true;
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) return null;
  try {
    // Indirected through a variable so bundlers treat this as optional and don't
    // fail the build when @sentry/node isn't installed.
    const name = '@sentry/node';
    const mod = (await import(/* webpackIgnore: true */ name)) as unknown as SentryLike;
    mod.init?.({
      dsn,
      environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? 'development',
      tracesSampleRate: 0,
    });
    sentry = mod;
    log.info('sentry initialised');
  } catch {
    log.warn('SENTRY_DSN is set but @sentry/node is not installed — errors will log only');
  }
  return sentry;
}

export function captureError(error: unknown, context?: Record<string, unknown>): void {
  log.error(error instanceof Error ? error.message : String(error), {
    ...context,
    err: error,
  });

  // Fire-and-forget: reporting must not add latency to the request that failed.
  void loadSentry()
    .then((s) => s?.captureException(error, { extra: context }))
    .catch(() => {});
}

/** Structured logger for non-error web-side events. */
export const logger = log;
