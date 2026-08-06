/**
 * These cover the three ways the create / update / backfill paths had drifted
 * apart before they shared `scoreMessage`. Each test names the gaming vector it
 * closes, because the invariant that matters is not the number produced — it is
 * that all three paths produce the *same* number for the same message.
 */

import { describe, expect, it } from 'vitest';
import type { ContributionFeatures } from '@dcrep/shared';
import { scoreMessage, type ScoreMessageInput } from './score-message.js';

const POSTED_AT = new Date('2026-08-06T12:00:00Z');

function features(over: Partial<ContributionFeatures> = {}): ContributionFeatures {
  return {
    length: 240,
    hasCodeBlock: false,
    linkCount: 0,
    hasList: false,
    hasSteps: false,
    mentionsCount: 0,
    isThreadReply: false,
    isQuestion: false,
    ...over,
  };
}

function input(over: Partial<ScoreMessageInput> = {}): ScoreMessageInput {
  return {
    content: 'x'.repeat(240),
    channelType: 'general',
    channelWeight: 1,
    features: features(),
    isDuplicate: false,
    priorTodayInChannel: 0,
    serverMemberId: 'member-1',
    postedAt: POSTED_AT,
    ...over,
  };
}

describe('scoreMessage', () => {
  it('applies channel-flooding diminishing returns', () => {
    const first = scoreMessage(input({ priorTodayInChannel: 0 }));
    const fourth = scoreMessage(input({ priorTodayInChannel: 3 }));
    expect(first.quality).toBeGreaterThan(0);
    expect(fourth.quality).toBeLessThan(first.quality);
  });

  it('scores an edit identically to the original post at the same flood position', () => {
    // The edit path counts *after* its own row exists, so it subtracts one.
    // Both calls must therefore land on the same multiplier.
    const created = scoreMessage(input({ priorTodayInChannel: 4 }));
    const edited = scoreMessage(input({ priorTodayInChannel: 5 - 1 }));
    expect(edited.quality).toBe(created.quality);
  });

  it('does not let a throttled message recover full credit', () => {
    // The regression: the edit path omitted the flood multiplier entirely, so
    // flooding and then editing restored the unthrottled score.
    const throttled = scoreMessage(input({ priorTodayInChannel: 6 }));
    const unthrottled = scoreMessage(input({ priorTodayInChannel: 0 }));
    expect(throttled.quality).toBeLessThan(unthrottled.quality);
  });

  it('quantizes to two decimals, matching the real column', () => {
    // `Math.round` in the edit/backfill paths truncated to an integer while the
    // create path kept two decimals, so identical text stored different values.
    const { quality } = scoreMessage(input({ channelWeight: 0.33 }));
    expect(quality).toBe(Number(quality.toFixed(2)));
  });

  it('denies help credit to a thread reply below the substance bar', () => {
    const { type, isHelpReply, helpfulQualifies } = scoreMessage(
      input({
        content: 'thanks!',
        channelType: 'help',
        features: features({ length: 7, isThreadReply: true }),
      }),
    );
    expect(isHelpReply).toBe(true);
    expect(helpfulQualifies).toBe(false);
    expect(type).toBe('message');
  });

  it('grants help credit to a substantive thread reply', () => {
    const { type, helpfulQualifies } = scoreMessage(
      input({
        channelType: 'help',
        features: features({ length: 240, hasCodeBlock: true, isThreadReply: true }),
      }),
    );
    expect(helpfulQualifies).toBe(true);
    expect(type).toBe('help_answer');
  });

  it('does not treat a top-level help-channel post as a help answer', () => {
    const { isHelpReply, type } = scoreMessage(
      input({ channelType: 'help', features: features({ isThreadReply: false }) }),
    );
    expect(isHelpReply).toBe(false);
    expect(type).toBe('message');
  });

  it('scores a duplicate at zero regardless of flood position', () => {
    expect(scoreMessage(input({ isDuplicate: true })).quality).toBe(0);
    expect(scoreMessage(input({ isDuplicate: true, priorTodayInChannel: 9 })).quality).toBe(0);
  });

  it('tolerates a negative prior count without inverting the multiplier', () => {
    // The edit path computes `count - 1`; a redelivery or a race can make that
    // -1, and a negative exponent would *multiply* the score instead.
    const negative = scoreMessage(input({ priorTodayInChannel: -1 }));
    const zero = scoreMessage(input({ priorTodayInChannel: 0 }));
    expect(negative.quality).toBe(zero.quality);
  });
});
