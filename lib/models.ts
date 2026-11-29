export type ModelOption = { value: string; label: string };

export const CLAUDE_OPUS_5_5 = "anthropic/claude-opus-5.5";
export const CLAUDE_SONNET_5_5 = "anthropic/claude-sonnet-5.5";

export function usesDefaultTemperature(model: string): boolean {
  return model === CLAUDE_OPUS_5_5 || model === CLAUDE_SONNET_5_5;
}

// AI models offered in the UI. `value` is the OpenRouter slug sent to the
// API; `label` is the friendly name shown to the user.
export const MODEL_OPTIONS: ModelOption[] = [
  { value: "anthropic/claude-sonnet-4.6", label: "Claude Sonnet 4.6" },
  { value: "anthropic/claude-opus-4.7", label: "Claude Opus 4.7" },
  { value: CLAUDE_OPUS_5_5, label: "Claude Opus 5.5" },
  { value: CLAUDE_SONNET_5_5, label: "Claude Sonnet 5.5" },
  { value: "openai/gpt-5.4", label: "GPT-5.4" },
  { value: "google/gemini-3-flash-preview", label: "Gemini 3 Flash" },
  { value: "google/gemini-3.1-pro-preview", label: "Gemini 3.1 Pro" },
  { value: "google/gemini-4-argon", label: "Gemini 4 Argon" },
  { value: "qwen/qwen4-max", label: "Qwen4 Max" },
];

export const MODEL_SLUGS: string[] = MODEL_OPTIONS.map((m) => m.value);
