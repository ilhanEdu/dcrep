/** Shapes shared across the ai-judge package. Mirrors @dcrep/db's brain rows
 *  structurally (no dependency on the db package — this package stays pure). */

export interface BrainInput {
  /** One sentence: what this server is about. */
  about: string;
  /** Value chips, e.g. ["helpful_answers", "deep_discussion"]. */
  values: string[];
  /** Plain text: what should never earn points here. */
  neverRewarded: string;
  /** Free-text notes for the AI (community slang, culture). */
  knowledge: string;
}

export interface BrainExampleInput {
  contentExcerpt: string;
  verdict: 'great' | 'ok' | 'junk';
  adminNote?: string | null;
}

export interface JudgeMessageInput {
  content: string;
  channelType: string;
  isThreadReply: boolean;
  /** Heuristic quality (0-100) — given to the judge as a weak prior. */
  heuristicScore: number;
}

export interface JudgeVerdict {
  /** 0–100 quality as judged by the model. */
  score: number;
  /** One short sentence shown to admins ("why"). */
  reason: string;
}

/** Injectable model caller — the real one hits Anthropic; tests use a mock. */
export type ModelCaller = (params: {
  system: string;
  user: string;
}) => Promise<string>;
