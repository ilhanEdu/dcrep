/**
 * Event: messageReactionRemove (§4.5) — remove the validation weight
 * retroactively and recompute the author's score.
 */

import type { MessageReaction, PartialMessageReaction, PartialUser, User } from 'discord.js';
import { db, removeBookmark, removeReaction, resolveContext } from '@dcrep/db';
import { guildInput, userInput } from '../lib/discord-map.js';
import { queueRecompute } from '../services/score-service.js';

export async function onMessageReactionRemove(
  reaction: MessageReaction | PartialMessageReaction,
  user: User | PartialUser,
): Promise<void> {
  if (user.bot) return;
  const full = reaction.partial ? await reaction.fetch().catch(() => null) : reaction;
  if (!full || !full.message.guild) return;
  const reactor = user.partial ? await user.fetch().catch(() => null) : user;
  if (!reactor) return;

  const { serverMember } = await resolveContext(db, guildInput(full.message.guild), userInput(reactor));
  const authorId = await removeReaction(
    db,
    full.message.id,
    serverMember.id,
    full.emoji.name ?? full.emoji.toString(),
  );
  if (authorId) queueRecompute(authorId);

  // § Impact — taking a 🔖 back removes the save.
  if (full.emoji.name === '🔖') {
    const unsaved = await removeBookmark(db, full.message.id, serverMember.id);
    if (unsaved) queueRecompute(unsaved);
  }
}
