/**
 * Anthropic-backed ModelCaller. Uses the official SDK with structured outputs
 * (output_config.format) so the response is schema-guaranteed JSON.
 *
 * Model: cheap-tier judge by default (claude-haiku-4-5) — the product's
 * economics are built around ~$1-3/server/month; override with AI_JUDGE_MODEL.
 * Note: JSON-schema numeric bounds (minimum/maximum) aren't supported by
 * structured outputs, so score clamping happens in parseVerdict.
 */

import Anthropic from '@anthropic-ai/sdk';
import type { ModelCaller } from './types.js';

export const DEFAULT_JUDGE_MODEL = 'claude-haiku-4-5';

const VERDICT_SCHEMA = {
  type: 'object' as const,
  properties: {
    score: {
      type: 'integer' as const,
      description: 'Quality score from 0 (no value) to 100 (exceptional).',
    },
    reason: {
      type: 'string' as const,
      description: 'One short sentence explaining the score.',
    },
  },
  required: ['score', 'reason'],
  additionalProperties: false as const,
};

export interface AnthropicCallerOptions {
  apiKey?: string;
  model?: string;
  /** Per-call timeout in ms (judgments are tiny; keep this tight). */
  timeoutMs?: number;
  /** Response cap — verdicts need ~256; insights need more. */
  maxTokens?: number;
  /** Structured-outputs schema; defaults to the verdict schema. Null = free-form. */
  jsonSchema?: Record<string, unknown> | null;
}

export function createAnthropicCaller(opts: AnthropicCallerOptions = {}): ModelCaller {
  const client = new Anthropic({
    apiKey: opts.apiKey ?? process.env.ANTHROPIC_API_KEY,
    timeout: opts.timeoutMs ?? 60_000,
    maxRetries: 1,
  });
  const model = opts.model ?? process.env.AI_JUDGE_MODEL ?? DEFAULT_JUDGE_MODEL;
  const schema = opts.jsonSchema === undefined ? VERDICT_SCHEMA : opts.jsonSchema;

  return async ({ system, user }) => {
    const response = await client.messages.create({
      model,
      max_tokens: opts.maxTokens ?? 256,
      system,
      messages: [{ role: 'user', content: user }],
      ...(schema
        ? {
            output_config: {
              format: { type: 'json_schema' as const, schema },
            },
          }
        : {}),
    });

    if (response.stop_reason === 'refusal') {
      throw new Error('Judge model refused the request.');
    }

    const text = response.content.find(
      (b): b is Anthropic.TextBlock => b.type === 'text',
    );
    if (!text) throw new Error('Judge model returned no text content.');
    return text.text;
  };
}

/** The model id a caller created with these options would use (for audit rows). */
export function resolveJudgeModel(opts: AnthropicCallerOptions = {}): string {
  return opts.model ?? process.env.AI_JUDGE_MODEL ?? DEFAULT_JUDGE_MODEL;
}
