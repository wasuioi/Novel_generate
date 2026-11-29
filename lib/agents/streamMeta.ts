import type { AgentCall } from "@/lib/types";
import { z } from "zod";

// Name of the HTTP response header that carries the per-request delimiter.
export const COST_DELIMITER_HEADER = "x-cost-delimiter";

// Metadata appended to the writer stream after the chapter text, separated by
// a random nonce delivered via the x-cost-delimiter header. A fresh UUID per
// request is effectively impossible for the model to emit, so it is safe
// against false matches inside generated prose. Carries the cost AND the model's
// finish reason, so the client can tell a finished chapter from a truncated one
// (provider drop, length cap, content filter, …) instead of silently keeping a
// partial draft.
export type WriterMeta = {
  cost: AgentCall | null;
  actualUsd?: number;
  promptTokens?: number;
  completionTokens?: number;
  finishReason: string | null;
  // Whether the stream errored upstream — just a flag. The raw provider error
  // stays out of the response.
  errored: boolean;
};

const usd = z.number().finite().nonnegative();
const tokens = z.number().int().nonnegative();
const writerMeta = z.object({
  cost: z.object({
    agent: z.literal("writer"),
    model: z.string(),
    promptTokens: tokens,
    completionTokens: tokens,
    costUsd: usd,
  }).nullable().default(null),
  actualUsd: usd.optional(),
  promptTokens: tokens.optional(),
  completionTokens: tokens.optional(),
  finishReason: z.string().nullable().default(null),
  errored: z.boolean().default(false),
});

export function extractWriterMeta(buffer: string, delimiter: string): WriterMeta | null {
  if (!delimiter) return null;
  const idx = buffer.indexOf(delimiter);
  if (idx < 0) return null;
  try {
    return writerMeta.parse(JSON.parse(buffer.slice(idx + delimiter.length)));
  } catch {
    return null;
  }
}
