import { MAX_OUTPUT_TOKENS } from "./agents/config";
import { COST_DELIMITER_HEADER, extractWriterMeta } from "./agents/streamMeta";
import { buildMessages } from "./prompt";
import type { Novel } from "./types";

export function buildWriterRequest(novel: Novel) {
  const { model, temperature, targetChars } = novel.settings;
  return {
    model,
    temperature,
    maxTokens: Math.min(targetChars * 2, MAX_OUTPUT_TOKENS),
    messages: buildMessages(novel),
  };
}

export async function generateEvalDraft(request: ReturnType<typeof buildWriterRequest>) {
  const started = performance.now();
  let response: Response;
  let buffer: string;
  try {
    response = await fetch("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    });
    if (!response.ok) throw new Error();
    buffer = await response.text();
  } catch {
    throw new Error("The writer request failed.");
  }
  const delimiter = response.headers.get(COST_DELIMITER_HEADER) ?? "";
  const meta = extractWriterMeta(buffer, delimiter);
  const text = buffer.slice(0, buffer.indexOf(delimiter));
  if (!meta || meta.finishReason !== "stop" || meta.errored || !text.trim()) {
    throw new Error("The writer did not return a complete draft.");
  }
  return {
    text,
    elapsedMs: Math.round(performance.now() - started),
    actualUsd: meta.actualUsd,
    estimatedUsd: meta.cost?.costUsd,
    promptTokens: meta.promptTokens ?? meta.cost?.promptTokens,
    completionTokens: meta.completionTokens ?? meta.cost?.completionTokens,
  };
}
