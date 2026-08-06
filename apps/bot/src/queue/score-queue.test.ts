import { describe, expect, it, vi } from 'vitest';
import { createInMemoryScoreQueue } from './score-queue.js';

describe('createInMemoryScoreQueue', () => {
  it('coalesces rapid enqueues for the same member into one run', async () => {
    const handler = vi.fn(async () => {});
    const q = createInMemoryScoreQueue(handler, { debounceMs: 20 });
    q.enqueue('A');
    q.enqueue('A');
    q.enqueue('A');
    await q.drain();
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith('A');
  });

  it('runs distinct members separately', async () => {
    const handler = vi.fn(async () => {});
    const q = createInMemoryScoreQueue(handler, { debounceMs: 20 });
    q.enqueue('A');
    q.enqueue('B');
    await q.drain();
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('routes handler errors to onError without throwing', async () => {
    const onError = vi.fn();
    const q = createInMemoryScoreQueue(async () => {
      throw new Error('boom');
    }, { debounceMs: 5, onError });
    q.enqueue('A');
    await q.drain();
    expect(onError).toHaveBeenCalledOnce();
  });

  it('never exceeds maxConcurrent handlers at once', async () => {
    let running = 0;
    let peak = 0;
    const q = createInMemoryScoreQueue(
      async () => {
        running++;
        peak = Math.max(peak, running);
        await new Promise((r) => setTimeout(r, 5));
        running--;
      },
      { debounceMs: 1, maxConcurrent: 3 },
    );

    // A backlog replay looks like this: many distinct ids enqueued at once.
    for (let i = 0; i < 50; i++) q.enqueue(`member-${i}`);
    await q.drain();

    expect(peak).toBeLessThanOrEqual(3);
    expect(peak).toBeGreaterThan(1); // actually parallel, not accidentally serial
  });

  it('drains every enqueued member exactly once under the cap', async () => {
    const seen: string[] = [];
    const q = createInMemoryScoreQueue(
      async (id) => {
        await new Promise((r) => setTimeout(r, 1));
        seen.push(id);
      },
      { debounceMs: 1, maxConcurrent: 4 },
    );

    const ids = Array.from({ length: 25 }, (_, i) => `m${i}`);
    for (const id of ids) q.enqueue(id);
    await q.drain();

    expect(seen.sort()).toEqual([...ids].sort());
    expect(q.size()).toBe(0);
  });

  it('does not starve a continuously-active member (maxWaitMs)', async () => {
    vi.useFakeTimers();
    try {
      const handler = vi.fn(async () => {});
      const q = createInMemoryScoreQueue(handler, { debounceMs: 100, maxWaitMs: 250 });

      // Re-enqueue faster than the debounce window, forever. Under a pure
      // sliding debounce this member would never run.
      for (let i = 0; i < 10; i++) {
        q.enqueue('chatty');
        await vi.advanceTimersByTimeAsync(50);
      }

      expect(handler).toHaveBeenCalled();
      expect(handler).toHaveBeenCalledWith('chatty');
    } finally {
      vi.useRealTimers();
    }
  });
});
