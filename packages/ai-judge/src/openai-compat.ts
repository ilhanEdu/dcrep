/**
 * OpenAI-compatible ModelCaller — one adapter that covers OpenAI, Gemini
 * (compat endpoint), Groq, OpenRouter, Mistral, DeepSeek, Together, xAI,
 * self-hosted Ollama, and anything else speaking /chat/completions.
 *
 * JSON-mode support varies wildly across providers, so the request is sent
 * with `response_format: {type: "json_object"}` first and retried once
 * without it on a 4xx — parseVerdict tolerates prose-wrapped JSON anyway.
 */

import type { ModelCaller } from './types.js';

export interface OpenAICompatOptions {
  baseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs?: number;
  maxTokens?: number;
}

interface ChatCompletionResponse {
  choices?: { message?: { content?: string | null } }[];
  error?: { message?: string };
}

export function createOpenAICompatCaller(opts: OpenAICompatOptions): ModelCaller {
  const url = `${opts.baseUrl.replace(/\/+$/, '')}/chat/completions`;
  const timeoutMs = opts.timeoutMs ?? 30_000;

  const request = async (system: string, user: string, jsonMode: boolean): Promise<Response> => {
    const body: Record<string, unknown> = {
      model: opts.model,
      max_tokens: opts.maxTokens ?? 256,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    };
    if (jsonMode) body.response_format = { type: 'json_object' };

    return fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${opts.apiKey}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  };

  return async ({ system, user }) => {
    let res = await request(system, user, true);
    // Some providers reject response_format for some models — retry plain.
    if (res.status >= 400 && res.status < 500) {
      res = await request(system, user, false);
    }
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(`Judge provider HTTP ${res.status}: ${detail.slice(0, 300)}`);
    }

    const json = (await res.json()) as ChatCompletionResponse;
    if (json.error?.message) throw new Error(`Judge provider error: ${json.error.message}`);
    const content = json.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) {
      throw new Error('Judge provider returned no content.');
    }
    return content;
  };
}
