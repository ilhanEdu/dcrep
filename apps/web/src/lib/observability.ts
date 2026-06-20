/**
 * Lightweight error capture (§7.9). Structured logging now; a drop-in point for
 * Sentry later — set SENTRY_DSN and forward from here once the SDK is added.
 */

export function captureError(error: unknown, context?: Record<string, unknown>): void {
  const payload = {
    level: 'error',
    message: error instanceof Error ? error.message : String(error),
    stack: error instanceof Error ? error.stack : undefined,
    ...context,
    ts: new Date().toISOString(),
  };
  console.error('[error]', JSON.stringify(payload));
  // if (process.env.SENTRY_DSN) Sentry.captureException(error, { extra: context });
}
