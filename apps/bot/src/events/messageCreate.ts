/**
 * Event: messageCreate (§4.1).
 *
 * ignore bots/webhooks → resolve member → extract features → content hash →
 * originality check → channel-flooding diminishing returns → fake-helpful gate
 * → quality score → persist Contribution Object → enqueue recompute → run
 * spam-burst + content-duplication detection → track thread engagement.
 */

import type { Message } from 'discord.js';
import { contentHash, round } from '@dcrep/shared';
import { scoreContributionQuality, QUALITY } from '@dcrep/scoring';
import { floodingMultiplier, qualifiesAsHelpful } from '@dcrep/anti-gaming';
import {
  bumpThreadEngagement,
  channelMessageCount24h,
  db,
  isDuplicateForMember,
  recordContribution,
  recordFlag,
  resolveContext,
  touchActivity,
} from '@dcrep/db';
import { extractFeatures } from '../lib/feature-extract.js';
import { isServerApproved } from '../lib/waitlist.js';
import { resolveChannel } from '../lib/channel.js';
import { guildInput, userInput } from '../lib/discord-map.js';
import { queueRecompute } from '../services/score-service.js';
import { checkContentDuplication, checkSpamBurst } from '../services/anti-gaming-service.js';
import { enqueueJudgment, shouldJudge } from '../services/ai-judge-service.js';

export async function onMessageCreate(message: Message): Promise<void> {
  // §4.14 — ignore all bot and webhook messages.
  if (message.author.bot || message.webhookId) return;
  if (!message.inGuild()) return;
  if (!message.content || message.content.trim().length === 0) return;

  const { server, serverMember } = await resolveContext(
    db,
    guildInput(message.guild),
    userInput(message.author),
  );
  if (!isServerApproved(server)) return; // closed-beta — scoring paused until the server is approved
  if (!server.setupComplete) return; // §16 #11 — scoring paused until setup is done
  if (serverMember.optedOut) return; // §privacy — opted-out members aren't scored

  const { type: channelType, weight: channelWeight } = await resolveChannel(server.id, message);
  if (channelType === 'excluded') return;

  const isThread = message.channel.isThread();
  const features = extractFeatures({
    content: message.content,
    isThreadReply: isThread,
    mentionsCount: message.mentions.users.size,
  });
  const hash = contentHash(message.content);

  // These two reads are independent of each other and both gate the quality
  // score, so they overlap instead of queueing. The handler runs on every
  // message in every guild; each avoided round-trip is multiplied by the whole
  // platform's message volume.
  const [isDuplicate, priorToday] = await Promise.all([
    isDuplicateForMember(db, serverMember.id, hash, QUALITY.originalityWindowHours),
    channelMessageCount24h(db, serverMember.id, message.channelId),
  ]);

  // §11 — fake-helpful gate: a help-channel reply only earns help credit if it
  // clears the substance bar (length / code / link / steps).
  const isHelpReply = channelType === 'help' && features.isThreadReply;
  const helpfulQualifies =
    !isHelpReply ||
    qualifiesAsHelpful({
      memberId: serverMember.id,
      length: features.length,
      hasCodeBlock: features.hasCodeBlock,
      linkCount: features.linkCount,
      hasSteps: features.hasSteps,
      postedAt: message.createdAt,
      firstReactionAt: null,
    });

  let quality = scoreContributionQuality({
    content: message.content,
    channelType,
    features,
    isDuplicate,
  });

  // §11 — channel-flooding diminishing returns: the Nth message in this channel
  // over the trailing 24h is worth a shrinking fraction (1.0, 0.6, 0.36, …).
  const floodFactor = floodingMultiplier(priorToday);
  if (floodFactor < 1) quality = round(quality * floodFactor);

  // Admin-configured per-channel weight override (default 1).
  if (channelWeight !== 1) quality = round(quality * channelWeight);

  await recordContribution(db, {
    serverMemberId: serverMember.id,
    channelDiscordId: message.channelId,
    channelType,
    messageDiscordId: message.id,
    contentHash: hash,
    content: message.content,
    features,
    qualityScore: quality,
    type: isHelpReply && helpfulQualifies ? 'help_answer' : 'message',
  });

  // Nothing below reads lastActive, so don't make the message wait on it.
  void touchActivity(db, serverMember.id).catch((err) =>
    console.error('[messageCreate] touchActivity failed:', err),
  );
  queueRecompute(serverMember.id);

  // Phase 2 (shadow mode) — AI-judge the message asynchronously. Additive:
  // stores a verdict in ai_scores for heuristic-vs-AI comparison; never
  // affects quality/ranks until the blend is flipped on after the eval gate.
  if (shouldJudge(quality, features.length)) {
    enqueueJudgment({
      serverId: server.id,
      contentHash: hash,
      content: message.content,
      channelType,
      isThreadReply: features.isThreadReply,
      heuristicScore: quality,
    });
  }

  // Everything past this point is bookkeeping the sender never waits on, and
  // none of it feeds the contribution row that was just written. Running it
  // concurrently — and off the awaited path — keeps the per-message cost close
  // to the writes that actually matter, instead of the sum of every detector.
  const followUps: Promise<unknown>[] = [];

  // §11 — a help reply that fell short of the substance bar is surfaced.
  if (isHelpReply && !helpfulQualifies) {
    followUps.push(
      recordFlag(db, {
        serverId: server.id,
        flagType: 'fake_helpful',
        involvedMemberIds: [serverMember.id],
        evidence: { length: features.length, reason: 'below_help_substance_bar' },
      }),
    );
  }

  // §11 — spam-burst + content-duplication run over stored history. Both may
  // penalize, and both already enqueue their own recomputes internally.
  followUps.push(
    (async () => {
      const [penalized, duplicated] = await Promise.all([
        checkSpamBurst(server.id, serverMember.id, message.channelId),
        checkContentDuplication(server.id, serverMember.id, {
          messageId: message.id,
          content: message.content,
        }),
      ]);
      if (penalized && !duplicated) queueRecompute(serverMember.id);
    })(),
  );

  // §4.6 — track engagement on the thread's starter contribution.
  if (isThread) {
    followUps.push(
      bumpThreadEngagement(db, message.channelId, serverMember.id).then((starterAuthorId) => {
        if (starterAuthorId) queueRecompute(starterAuthorId);
      }),
    );
  }

  const settled = await Promise.allSettled(followUps);
  for (const r of settled) {
    if (r.status === 'rejected') {
      console.error('[messageCreate] follow-up failed:', r.reason);
    }
  }
}
