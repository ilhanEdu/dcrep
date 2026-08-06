import { describe, expect, it } from 'vitest';
import { createIngestLimiter } from './ingest-limiter.js';

/** A promise plus the handle to settle it from the test. */
function deferred() {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

describe('createIngestLimiter', () => {
  it('runs work immediately while under the concurrency cap', async () => {
    const limiter = createIngestLimiter({ maxConcurrent: 2, maxQueued: 10 });
    let ran = 0;
    expect(limiter.submit(async () => void ran++)).toBe(true);
    expect(limiter.submit(async () => void ran++)).toBe(true);
    await limiter.drain();
    expect(ran).toBe(2);
  });

  it('never exceeds the concurrency cap', async () => {
    const limiter = createIngestLimiter({ maxConcurrent: 3, maxQueued: 100 });
    let running = 0;
    let peak = 0;
    const gate = deferred();

    for (let i = 0; i < 20; i++) {
      limiter.submit(async () => {
        running++;
        peak = Math.max(peak, running);
        await gate.promise;
        running--;
      });
    }
    await tick();
    expect(peak).toBe(3);
    expect(limiter.stats().inFlight).toBe(3);
    expect(limiter.stats().queued).toBe(17);

    gate.resolve();
    await limiter.drain();
    expect(peak).toBe(3);
  });

  it('queues past the concurrency cap, then sheds past the queue cap', async () => {
    const limiter = createIngestLimiter({ maxConcurrent: 1, maxQueued: 2 });
    const gate = deferred();
    const accepted: boolean[] = [];
    for (let i = 0; i < 5; i++) {
      accepted.push(limiter.submit(() => gate.promise));
    }
    // 1 running + 2 queued accepted; the remaining 2 shed.
    expect(accepted).toEqual([true, true, true, false, false]);
    expect(limiter.stats().shed).toBe(2);

    gate.resolve();
    await limiter.drain();
  });

  it('reports each shed exactly once', async () => {
    const shedCounts: number[] = [];
    const limiter = createIngestLimiter({
      maxConcurrent: 1,
      maxQueued: 0,
      onShed: (total) => shedCounts.push(total),
    });
    const gate = deferred();
    limiter.submit(() => gate.promise);
    limiter.submit(async () => {});
    limiter.submit(async () => {});
    expect(shedCounts).toEqual([1, 2]);

    gate.resolve();
    await limiter.drain();
  });

  it('recovers capacity after a handler rejects', async () => {
    // The regression that matters: a slot leaked on the failure path would
    // shrink capacity with every error until the bot silently stopped scoring.
    const errors: unknown[] = [];
    const limiter = createIngestLimiter({
      maxConcurrent: 1,
      maxQueued: 10,
      onError: (e) => errors.push(e),
    });

    for (let i = 0; i < 5; i++) {
      limiter.submit(async () => {
        throw new Error(`boom ${i}`);
      });
    }
    await limiter.drain();

    expect(errors).toHaveLength(5);
    expect(limiter.stats().inFlight).toBe(0);
    expect(limiter.stats().shed).toBe(0);

    // Capacity is intact: more work still runs.
    let ranAfter = false;
    limiter.submit(async () => void (ranAfter = true));
    await limiter.drain();
    expect(ranAfter).toBe(true);
  });

  it('submit never throws when the handler throws synchronously', async () => {
    const errors: unknown[] = [];
    const limiter = createIngestLimiter({
      maxConcurrent: 2,
      maxQueued: 2,
      onError: (e) => errors.push(e),
    });
    expect(() =>
      limiter.submit((() => {
        throw new Error('sync boom');
      }) as unknown as () => Promise<unknown>),
    ).not.toThrow();
    await limiter.drain();
    expect(errors).toHaveLength(1);
  });

  it('drain resolves immediately when idle', async () => {
    const limiter = createIngestLimiter({ maxConcurrent: 2, maxQueued: 2 });
    await expect(limiter.drain()).resolves.toBeUndefined();
  });

  it('drain waits for queued work, not just in-flight work', async () => {
    const limiter = createIngestLimiter({ maxConcurrent: 1, maxQueued: 10 });
    let completed = 0;
    const gate = deferred();
    limiter.submit(async () => {
      await gate.promise;
      completed++;
    });
    for (let i = 0; i < 4; i++) limiter.submit(async () => void completed++);

    let drained = false;
    const p = limiter.drain().then(() => void (drained = true));
    await tick();
    expect(drained).toBe(false);

    gate.resolve();
    await p;
    expect(completed).toBe(5);
  });
});
