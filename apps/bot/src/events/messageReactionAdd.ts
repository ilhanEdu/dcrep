/**
 * Event: messageReactionAdd (§4.4) — record a reaction weighted by the
 * reactor's tier, recompute the contribution author's score, then run
 * reaction-trading detection over the reactor↔author pair.
 */

import type { MessageReaction, PartialMessageReaction, PartialUser, User } from 'discord.js';
import { VALIDATION } from '@dcrep/scoring';
import { db, recordReaction, resolveContext } from '@dcrep/db';
import { guildInput, userInput } from '../lib/discord-map.js';
import { queueRecompute } from '../services/score-service.js';
import { checkReactionTrading } from '../services/anti-gaming-service.js';

export async function onMessageReactionAdd(
  reaction: MessageReaction | PartialMessageReaction,
  user: User | PartialUser,
): Promise<void> {
  if (user.bot) return;
  const full = reaction.partial ? await reaction.fetch().catch(() => null) : reaction;
  if (!full || !full.message.guild) return;
  const reactor = user.partial ? await user.fetch().catch(() => null) : user;
  if (!reactor) return;

  const { server, serverMember } = await resolveContext(
    db,
    guildInput(full.message.guild),
    userInput(reactor),
  );
  if (serverMember.optedOut) return;

  const weight = VALIDATION.reactionWeightByTier[serverMember.tier] ?? 0;
  const authorId = await recordReaction(db, {
    messageDiscordId: full.message.id,
    reactorServerMemberId: serverMember.id,
    emoji: full.emoji.name ?? full.emoji.toString(),
    reactorTier: serverMember.tier,
    weight,
  });
  if (authorId) {
    queueRecompute(authorId);
    // §4.4 — reaction-trading detection over the reactor↔author pair.
    await checkReactionTrading(server.id, serverMember.id, authorId);
  }
}
