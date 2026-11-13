/**
 * Event: messageReactionAdd (§4.4) — record a reaction weighted by the
 * reactor's tier, recompute the contribution author's score, then run
 * reaction-trading detection over the reactor↔author pair.
 */

import type { MessageReaction, PartialMessageReaction, PartialUser, User } from 'discord.js';
import { VALIDATION } from '@dcrep/scoring';
import { contentHash } from '@dcrep/shared';
import {
  addBrainExample,
  db,
  hasBrainExample,
  markSolved,
  recordBookmark,
  recordReaction,
  resolveContext,
} from '@dcrep/db';
import { guildInput, userInput } from '../lib/discord-map.js';
import { queueRecompute } from '../services/score-service.js';
import { checkReactionTrading } from '../services/anti-gaming-service.js';
import { aiJudgeEnabled } from '../services/ai-judge-service.js';

/** One emoji reaching this many reactions = the community endorsed the message. */
const HARVEST_REACTION_COUNT = 5;
/** Only harvest messages with some substance. */
const HARVEST_MIN_LENGTH = 80;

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

  // § Impact — 🔖 saves a message; ✅ from the member who opened a help thread
  // marks the answer that solved it.
  const emoji = full.emoji.name;
  if (emoji === '🔖') {
    const saved = await recordBookmark(db, full.message.id, serverMember.id);
    if (saved) queueRecompute(saved);
  } else if (emoji === '✅') {
    const channel = full.message.channel;
    if (channel.isThread() && channel.ownerId === reactor.id) {
      const solver = await markSolved(db, full.message.id, serverMember.id);
      if (solver) queueRecompute(solver);
    }
  }

  // Phase 2 §5 — implicit brain teaching: a message the community strongly
  // endorsed (one emoji hitting the threshold) becomes a 'great' example.
  // Fires exactly at the threshold so it runs at most once per emoji.
  if (aiJudgeEnabled() && full.count === HARVEST_REACTION_COUNT) {
    try {
      const msg = full.message.partial ? await full.message.fetch() : full.message;
      const content = msg.content?.trim();
      if (content && content.length >= HARVEST_MIN_LENGTH && !msg.author?.bot) {
        const excerpt = content.slice(0, 500);
        if (!(await hasBrainExample(db, server.id, excerpt))) {
          await addBrainExample(db, {
            serverId: server.id,
            contentExcerpt: excerpt,
            contentHash: contentHash(content),
            verdict: 'great',
            adminNote: `community-endorsed (${HARVEST_REACTION_COUNT}+ reactions)`,
            source: 'endorse',
          });
        }
      }
    } catch (err) {
      console.error('[ai-judge] reaction harvest failed:', err);
    }
  }
}
