/**
 * Pure message → ContributionFeatures extraction. No Discord types here so it
 * stays unit-testable; the messageCreate handler maps a discord.js Message onto
 * this input.
 */

import type { ContributionFeatures } from '@dcrep/shared';

const CODE_BLOCK_RE = /```[\s\S]*?```|`[^`]+`/;
const LINK_RE = /https?:\/\/\S+/g;
const LIST_RE = /^\s*(?:[-*•]|\d+[.)])\s+/m;
const STEPS_RE = /^\s*\d+[.)]\s+.+(?:\n\s*\d+[.)]\s+.+){1,}/m;

export interface RawMessage {
  content: string;
  isThreadReply?: boolean;
  mentionsCount?: number;
}

export function extractFeatures(msg: RawMessage): ContributionFeatures {
  const content = msg.content ?? '';
  const links = content.match(LINK_RE) ?? [];
  const trimmed = content.trim();
  return {
    length: trimmed.length,
    hasCodeBlock: CODE_BLOCK_RE.test(content),
    linkCount: links.length,
    hasList: LIST_RE.test(content),
    hasSteps: STEPS_RE.test(content),
    mentionsCount: msg.mentionsCount ?? 0,
    isThreadReply: msg.isThreadReply ?? false,
    isQuestion: /\?\s*$/.test(trimmed) || /^(how|why|what|when|where|can|does|is|should)\b/i.test(trimmed),
  };
}
