// @vitest-environment node
import { generateText } from "ai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { openRouterModel } from "@/lib/agents/openrouter";

afterEach(() => vi.unstubAllGlobals());

describe("OpenRouter temperature", () => {
  it.each([
    ["anthropic/claude-sonnet-5.5", undefined],
    ["anthropic/claude-opus-5.5", undefined],
    ["anthropic/claude-sonnet-4.6", 0.7],
  ])("sends the supported settings for %s", async (model, temperature) => {
    const request = vi.fn<typeof fetch>(async () => Response.json({
      choices: [{ message: { content: "A scene" }, finish_reason: "stop" }],
    }));
    vi.stubGlobal("fetch", request);

    await generateText({
      model: openRouterModel("test-key", model),
      prompt: "Write a scene.",
      temperature: 0.7,
    });

    expect(request).toHaveBeenCalledTimes(1);
    const body = JSON.parse(String(request.mock.calls[0][1]?.body));
    expect(body.model).toBe(model);
    if (temperature === undefined) {
      expect(body).not.toHaveProperty("temperature");
    } else {
      expect(body.temperature).toBe(temperature);
    }
  });
});
