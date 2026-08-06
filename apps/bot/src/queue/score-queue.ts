/**
 * Score-recompute queue.
 *
 * Events enqueue a member id; the queue coalesces rapid repeats (a member who
 * sends 5 messages in 10s triggers one recompute, not five) via a short debounce
 * window, then runs the handler under a concurrency cap. This is the in-process
 * implementation used in development and when REDIS_URL is unset. The interface
 * is intentionally small so a Redis/BullMQ-backed implementation can drop in for
 * production (Phase 4.12), giving durability + multi-process workers + the 24h
 * outage backlog (§4.15).
 *
 * Two properties matter under load and are enforced here:
 *
 *  - **Bounded concurrency.** Recompute issues ~8 sequential queries against a
 *    pool of 10 connections. Firing every ready member at once turns a backlog
 *    replay into thousands of interleaved queries fighting over those
 *    connections — slower than doing them a few at a time, and able to exhaust
 *    memory on a small VM.
 *  - **A bounded wait.** A pure sliding debounce starves continuously-active
 *    members: each new message pushes their timer out, so someone posting every
 *    second is never recomputed. `maxWaitMs` caps how long coalescing may delay
 *    a member from their first enqueue.
 */

export interface ScoreQueue {
  enqueue(serverMemberId: string): void;
  /** Wait for all pending work to drain (tests / graceful shutdown). */
  drain(): Promise<void>;
  size(): number;
}

export type RecomputeHandler = (serverMemberId: string) => Promise<void>;

export interface InMemoryQueueOptions {
  /** Coalesce window in ms before a member is recomputed. */
  debounceMs?: number;
  /** Upper bound on how long coalescing may delay a member. */
  maxWaitMs?: number;
  /** Maximum handlers running at once. Keep below the DB pool size. */
  maxConcurrent?: number;
  onError?: (err: unknown, serverMemberId: string) => void;
}

interface Pending {
  timer: NodeJS.Timeout;
  /** When this member was first enqueued in the current coalesce window. */
  firstEnqueuedAt: number;
}

export function createInMemoryScoreQueue(
  handler: RecomputeHandler,
  opts: InMemoryQueueOptions = {},
): ScoreQueue {
  const debounceMs = opts.debounceMs ?? 1500;
  const maxWaitMs = opts.maxWaitMs ?? Math.max(debounceMs, 10_000);
  const maxConcurrent = Math.max(1, opts.maxConcurrent ?? 6);

  const pending = new Map<string, Pending>();
  /** Debounced and waiting for a concurrency slot. */
  const ready: string[] = [];
  const queued = new Set<string>();
  const inflight = new Set<Promise<void>>();
  /** Resolvers for drain() calls waiting on a fully-empty queue. */
  let idleWaiters: (() => void)[] = [];

  const settleIfIdle = () => {
    if (pending.size || ready.length || inflight.size) return;
    const waiters = idleWaiters;
    idleWaiters = [];
    for (const resolve of waiters) resolve();
  };

  const pumpReady = () => {
    while (ready.length > 0 && inflight.size < maxConcurrent) {
      const id = ready.shift()!;
      queued.delete(id);
      const p = handler(id)
        .catch((err) => opts.onError?.(err, id))
        .finally(() => {
          inflight.delete(p);
          // Free slot — start the next one, then check for quiescence.
          pumpReady();
          settleIfIdle();
        });
      inflight.add(p);
    }
  };

  const promote = (id: string) => {
    pending.delete(id);
    if (queued.has(id)) return; // already waiting for a slot
    queued.add(id);
    ready.push(id);
    pumpReady();
  };

  return {
    enqueue(serverMemberId: string) {
      const now = Date.now();
      const existing = pending.get(serverMemberId);
      const firstEnqueuedAt = existing?.firstEnqueuedAt ?? now;

      // Never let coalescing push a member past maxWaitMs from their first
      // enqueue — otherwise a chatty member's score never updates.
      const remainingBudget = firstEnqueuedAt + maxWaitMs - now;
      const delay = Math.max(0, Math.min(debounceMs, remainingBudget));

      if (existing) clearTimeout(existing.timer);
      pending.set(serverMemberId, {
        firstEnqueuedAt,
        timer: setTimeout(() => promote(serverMemberId), delay),
      });
    },

    async drain() {
      // Flush pending debounce timers immediately, then wait for the ready
      // backlog AND everything in flight — including work started while waiting.
      for (const [id, p] of [...pending]) {
        clearTimeout(p.timer);
        promote(id);
      }
      if (!pending.size && !ready.length && !inflight.size) return;
      await new Promise<void>((resolve) => idleWaiters.push(resolve));
    },

    size() {
      return pending.size + ready.length + inflight.size;
    },
  };
}
