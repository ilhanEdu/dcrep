/**
 * Structured logging.
 *
 * Everything used to go through bare `console.log` with free-form strings, which
 * meant nothing was queryable: you could not ask "how many recompute failures in
 * the last hour" or "which server is erroring" without reading raw output. One
 * JSON object per line is greppable by a human *and* parseable by any log sink
 * (Fly, Vercel, Datadog, Loki) with no agent-side parsing rules.
 *
 * Deliberately dependency-free — a logger that can fail to load is worse than no
 * logger, and this is imported by both the bot and Next.js server code.
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LEVEL_ORDER: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

function minLevel(): number {
  const raw = (process.env.LOG_LEVEL ?? '').trim().toLowerCase() as LogLevel;
  return LEVEL_ORDER[raw] ?? LEVEL_ORDER.info;
}

/**
 * Keys whose values are never safe to log. Matched case-insensitively as a
 * substring, so `aiApiKeyEnc`, `DISCORD_BOT_TOKEN`, and `authorization` all hit.
 */
const REDACT = ['token', 'secret', 'password', 'apikey', 'api_key', 'authorization', 'cookie', 'dsn'];

function redactKey(key: string): boolean {
  const k = key.toLowerCase();
  return REDACT.some((r) => k.includes(r));
}

/** Depth-limited, cycle-safe sanitizer. Log context is untrusted by definition. */
function sanitize(value: unknown, depth = 0, seen = new WeakSet<object>()): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'bigint') return value.toString();
  if (typeof value !== 'object') return value;
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Error) {
    return { name: value.name, message: value.message, stack: value.stack };
  }
  if (depth >= 4) return '[depth-limit]';
  if (seen.has(value)) return '[circular]';
  seen.add(value);

  if (Array.isArray(value)) {
    return value.slice(0, 50).map((v) => sanitize(v, depth + 1, seen));
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = redactKey(k) ? '[redacted]' : sanitize(v, depth + 1, seen);
  }
  return out;
}

export interface LogContext {
  [key: string]: unknown;
}

export interface Logger {
  debug(msg: string, ctx?: LogContext): void;
  info(msg: string, ctx?: LogContext): void;
  warn(msg: string, ctx?: LogContext): void;
  error(msg: string, ctx?: LogContext): void;
  /** Derive a logger that stamps every line with extra context. */
  child(ctx: LogContext): Logger;
}

function emit(scope: string, bound: LogContext, level: LogLevel, msg: string, ctx?: LogContext): void {
  if (LEVEL_ORDER[level] < minLevel()) return;
  const line = {
    ts: new Date().toISOString(),
    level,
    scope,
    msg,
    ...(sanitize({ ...bound, ...ctx }) as Record<string, unknown>),
  };
  const out = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
  try {
    out(JSON.stringify(line));
  } catch {
    // Never let a logging failure take down the caller.
    out(`{"ts":"${line.ts}","level":"${level}","scope":"${scope}","msg":"${msg}"}`);
  }
}

export function createLogger(scope: string, bound: LogContext = {}): Logger {
  return {
    debug: (m, c) => emit(scope, bound, 'debug', m, c),
    info: (m, c) => emit(scope, bound, 'info', m, c),
    warn: (m, c) => emit(scope, bound, 'warn', m, c),
    error: (m, c) => emit(scope, bound, 'error', m, c),
    child: (c) => createLogger(scope, { ...bound, ...c }),
  };
}
