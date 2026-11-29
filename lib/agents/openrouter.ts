import { createOpenAICompatible, type MetadataExtractor } from "@ai-sdk/openai-compatible";
import { usesDefaultTemperature } from "@/lib/models";

const fetchWithoutTemperature: typeof fetch = (input, init) => {
  if (typeof init?.body !== "string") return fetch(input, init);

  // AI SDK v4 inserts a default temperature even if no value was passed.
  const body = JSON.parse(init.body);
  delete body.temperature;
  return fetch(input, { ...init, body: JSON.stringify(body) });
};

function billedUsage(chunk: unknown) {
  if (!chunk || typeof chunk !== "object" || !("usage" in chunk)) return;
  const usage = chunk.usage;
  if (!usage || typeof usage !== "object" || !("cost" in usage)) return;
  const cost = usage.cost;
  if (typeof cost === "number" && Number.isFinite(cost) && cost >= 0) {
    return { openrouter: { actualUsd: cost } };
  }
}

const metadataExtractor: MetadataExtractor = {
  extractMetadata: ({ parsedBody }) => billedUsage(parsedBody),
  createStreamExtractor() {
    let metadata: ReturnType<typeof billedUsage>;
    return {
      processChunk(chunk) { metadata = billedUsage(chunk) ?? metadata; },
      buildMetadata: () => metadata,
    };
  },
};

export function openRouterModel(apiKey: string, model: string) {
  return createOpenAICompatible({
    name: "openrouter",
    baseURL: "https://openrouter.ai/api/v1",
    apiKey,
    fetch: usesDefaultTemperature(model) ? fetchWithoutTemperature : undefined,
  })(model, {}, { includeUsage: true, metadataExtractor });
}
