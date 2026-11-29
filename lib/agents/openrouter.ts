import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { usesDefaultTemperature } from "@/lib/models";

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
    fetch: usesDefaultTemperature(model) ? fetchWithoutTemperature : undefined,
  })(model);
}
