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
});
