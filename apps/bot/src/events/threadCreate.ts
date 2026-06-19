/**
 * Event: threadCreate (§4.6) — track thread engagement. The "sparked
 * discussion" and "thread reach" bonuses are derived from reply/replier counts
 * stored on the originating contribution's features; a worker updates those as
 * the thread grows. This handler ensures the starter message is tracked.
 */

import type { ThreadChannel } from 'discord.js';

export async function onThreadCreate(thread: ThreadChannel): Promise<void> {
  // TODO (§4.6): link the thread to its starter contribution and begin
  // accumulating distinctRepliers / threadReplies for the validation bonuses.
  if (process.env.NODE_ENV !== 'production') {
    console.debug(`[thread] created: ${thread.name} (${thread.id})`);
  }
}
