/**
 * The judge — pure orchestration: build prompt → call model (injected) →
 * parse + clamp. No I/O of its own, fully testable with a mock caller.
 */

import { buildJudgePrompt } from './prompt.js';
import { parseVerdict } from './parse.js';
import type {
  BrainExampleInput,
  BrainInput,
  JudgeMessageInput,
  JudgeVerdict,
  ModelCaller,
} from './types.js';

export async function judgeMessage(
  callModel: ModelCaller,
  brain: BrainInput,
  examples: BrainExampleInput[],
  message: JudgeMessageInput,
): Promise<JudgeVerdict | null> {
  const { system, user } = buildJudgePrompt(brain, examples, message);
  const raw = await callModel({ system, user });
  return parseVerdict(raw);
}
