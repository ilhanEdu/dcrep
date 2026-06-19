/**
 * Score-recompute queue.
 *
 * Events enqueue a member id; the queue coalesces rapid repeats (a member who
 * sends 5 messages in 10s triggers one recompute, not five) via a short debounce
 * window, then runs the handler. This is the in-process implementation used in
 * development and when REDIS_URL is unset. The interface is intentionally small
 * so a Redis/BullMQ-backed implementation can drop in for production (Phase 4.12),
 * giving durability + multi-process workers + the 24h outage backlog (§4.15).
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
  onError?: (err: unknown, serverMemberId: string) => void;
}

export function createInMemoryScoreQueue(
  handler: RecomputeHandler,
  opts: InMemoryQueueOptions = {},
): ScoreQueue {
  const debounceMs = opts.debounceMs ?? 1500;
  const timers = new Map<string, NodeJS.Timeout>();
  const inflight = new Set<Promise<void>>();

  const run = (id: string) => {
    timers.delete(id);
    const p = handler(id)
      .catch((err) => opts.onError?.(err, id))
      .finally(() => inflight.delete(p));
    inflight.add(p);
  };

  return {
    enqueue(serverMemberId: string) {
      const existing = timers.get(serverMemberId);
      if (existing) clearTimeout(existing);
      timers.set(
        serverMemberId,
        setTimeout(() => run(serverMemberId), debounceMs),
      );
    },
    async drain() {
      // Flush pending debounce timers immediately.
      for (const [id, t] of [...timers]) {
        clearTimeout(t);
        run(id);
      }
      await Promise.all([...inflight]);
    },
    size() {
      return timers.size + inflight.size;
    },
  };
}
