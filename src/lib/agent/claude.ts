// The connection to Claude, the AI model. Only the files in this folder use it.

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type * as z from "zod";

// A small, cheap model sorts the tickets. A stronger one writes the answers.
export const SORTING_MODEL = "claude-haiku-5-5";
export const ANSWER_MODEL = "claude-sonnet-5-6";

// US dollars for one million tokens. A token is a piece of a word.
// Prices: https://platform.claude.com/docs/en/about-claude/pricing
const PRICES: Record<string, { input: number; output: number }> = {
  [SORTING_MODEL]: { input: 0.1, output: 0.5 },
  [ANSWER_MODEL]: { input: 2, output: 10 },
};

// How much one call used. It is saved with the step, so we can add up the costs.
export type Usage = {
  model: string;
  inputTokens: number;
  outputTokens: number;
  costMicros: number;
};

// Dollars per million tokens is the same as millionths of a dollar per token.
export function getCostMicros(model: string, inputTokens: number, outputTokens: number): number {
  const price = PRICES[model];
  return Math.round(inputTokens * price.input + outputTokens * price.output);
}

export function isClaudeSetUp(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

type Question<T> = {
  model: string;
  instructions: string; // written by us, always the same
  content: string; // the ticket, which can contain anything
  answerFormat: z.ZodType<T>; // the fields that the answer must have
};

// Sends one question to Claude. The answer always has the fields we asked for.
// Throws an error if Claude can't be reached or doesn't give a usable answer.
export async function askClaude<T>(question: Question<T>): Promise<{ answer: T; usage: Usage }> {
  // The library reads the key from ANTHROPIC_API_KEY.
  const client = new Anthropic({ timeout: 20_000, maxRetries: 1 }); // 20 seconds

  const response = await client.messages.parse({
    model: question.model,
    max_tokens: 4000,
    system: question.instructions,
    messages: [{ role: "user", content: question.content }],
    output_config: {
      effort: "low", // answer quickly, these are short tasks
      format: zodOutputFormat(question.answerFormat),
    },
  });

  // Other reasons are, for example, "refusal" or "max_tokens" (cut off).
  if (response.stop_reason !== "end_turn" || response.parsed_output === null) {
    throw new Error("Claude gave no usable answer: " + response.stop_reason);
  }

  const inputTokens = response.usage.input_tokens;
  const outputTokens = response.usage.output_tokens;
  return {
    answer: response.parsed_output,
    usage: {
      model: question.model,
      inputTokens: inputTokens,
      outputTokens: outputTokens,
      costMicros: getCostMicros(question.model, inputTokens, outputTokens),
    },
  };
}
