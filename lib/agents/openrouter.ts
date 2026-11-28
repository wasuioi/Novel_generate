import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { CLAUDE_OPUS_5_5 } from "@/lib/models";

const fetchWithoutTemperature: typeof fetch = (input, init) => {
  if (typeof init?.body !== "string") return fetch(input, init);

  // AI SDK v4 inserts a default temperature even if no value was passed.
  const body = JSON.parse(init.body);
  delete body.temperature;
  return fetch(input, { ...init, body: JSON.stringify(body) });
};

export function openRouterModel(apiKey: string, model: string) {
  return createOpenAICompatible({
    name: "openrouter",
    baseURL: "https://openrouter.ai/api/v1",
    apiKey,
    fetch: model === CLAUDE_OPUS_5_5 ? fetchWithoutTemperature : undefined,
  })(model);
}
