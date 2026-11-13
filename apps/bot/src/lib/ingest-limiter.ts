/**
 * Bounded concurrency for gateway event handlers.
 *
 * discord.js hands every inbound event straight to its listener, and each
 * scored message costs roughly ten database round trips. Nothing sat between
 * arrival rate and drain rate: when messages arrived faster than Postgres could
 * answer — a token launch, a listing announcement, a raid — handlers simply
 * accumulated, each holding message text alive while it waited. The process did
 * not slow down and recover, it was OOM-killed mid-write, and a raid was
 * therefore a denial of service against our own scoring engine.
 *
 * This caps both the work in flight and the work waiting, so memory stays
 * bounded by construction. Past that ceiling we shed, deliberately and
 * countably: a shed message is one unscored contribution, while an OOM is every
 * in-flight contribution lost plus however long the restart takes. Shedding is
 * the strictly smaller loss, and unlike the OOM it is visible.
 */

export interface IngestLimiterOptions {
  /** Handlers allowed to run at once. */
  maxConcurrent: number;
  /** Handlers allowed to wait for a slot before we start shedding. */
  maxQueued: number;
  /** Called once per shed event, for logging/alerting. */
  onShed?: (shedTotal: number) => void;
  /** Called when a handler rejects. */
  onError?: (err: unknown) => void;
}

export interface IngestLimiter {
  /**
   * Submit work. Returns false if it was shed rather than accepted.
   * Never throws and never rejects — safe to call from an event listener.
   */
  submit(fn: () => Promise<unknown>): boolean;
  /** Wait for everything accepted so far to finish (shutdown/tests). */
  drain(): Promise<void>;
  stats(): { inFlight: number; queued: number; shed: number };
}

export function createIngestLimiter(opts: IngestLimiterOptions): IngestLimiter {
  const maxConcurrent = Math.max(1, opts.maxConcurrent);
  const maxQueued = Math.max(0, opts.maxQueued);

  const waiting: (() => Promise<unknown>)[] = [];
  let inFlight = 0;
  let shed = 0;
  let idleWaiters: (() => void)[] = [];

  const settleIfIdle = (): void => {
    if (inFlight > 0 || waiting.length > 0) return;
    const waiters = idleWaiters;
    idleWaiters = [];
    for (const resolve of waiters) resolve();
  };

  const start = (fn: () => Promise<unknown>): void => {
    inFlight++;
    // The handler's own rejection must not escape into the event loop, and the
    // slot must be released on every path — otherwise one throwing handler
    // permanently shrinks capacity until nothing runs at all.
    void Promise.resolve()
      .then(fn)
      .catch((err) => opts.onError?.(err))
      .finally(() => {
        inFlight--;
        const next = waiting.shift();
        if (next) start(next);
        else settleIfIdle();
      });
  };

  return {
    submit(fn) {
      if (inFlight < maxConcurrent) {
        start(fn);
        return true;
      }
      if (waiting.length < maxQueued) {
        waiting.push(fn);
        return true;
      }
      shed++;
      opts.onShed?.(shed);
      return false;
    },

    async drain() {
      if (inFlight === 0 && waiting.length === 0) return;
      await new Promise<void>((resolve) => idleWaiters.push(resolve));
    },

    stats() {
      return { inFlight, queued: waiting.length, shed };
    },
  };
}
