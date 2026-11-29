// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/generate/route";
import { DEFAULT_NOVEL } from "../types";
import { buildWriterRequest, generateEvalDraft } from "../writerRequest";
import { COST_DELIMITER_HEADER } from "../agents/streamMeta";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it.each([0, 0.0008, undefined])("keeps billed USD %s separate from token estimates", async (cost) => {
  vi.stubEnv("OPENROUTER_API_KEY", "test-only");
  const request = buildWriterRequest(DEFAULT_NOVEL);
  const prose = "เธอเปิดประตู";
  vi.stubGlobal("fetch", vi.fn<typeof fetch>(async (input, init) => {
    if (input === "/api/generate") {
      return POST(new Request("http://localhost/api/generate", init));
    }
    expect(String(input)).toBe("https://openrouter.ai/api/v1/chat/completions");
    const body = JSON.parse(String(init?.body));
    expect(body.model).toBe(request.model);
    expect(body.stream_options.include_usage).toBe(true);
    const chunks = [
      { choices: [{ delta: { content: prose }, finish_reason: null }] },
      { choices: [{ delta: {}, finish_reason: "stop" }] },
      { choices: [], usage: { prompt_tokens: 12, completion_tokens: 3, cost } },
    ];
    const sse = chunks.map(chunk => "data: " + JSON.stringify(chunk) + "\n\n").join("");
    return new Response(sse + "data: [DONE]\n\n", { headers: { "Content-Type": "text/event-stream" } });
  }));
  const draft = await generateEvalDraft(request);
  expect(draft).toMatchObject({ text: prose, actualUsd: cost, promptTokens: 12, completionTokens: 3 });
  expect(draft.estimatedUsd).toBeGreaterThan(0);
  expect(draft.elapsedMs).toBeGreaterThanOrEqual(0);
});

it.each([
  "partial",
  'partial|{"errored":false,"finishReason":"length"}',
  'partial|{"errored":true,"finishReason":"stop"}',
  'partial|{"finishReason":"stop","actualUsd":"invalid"}',
  '|{"finishReason":"stop"}',
])("rejects incomplete or malformed drafts", async (body) => {
  vi.stubGlobal("fetch", async () => new Response(body, { headers: { [COST_DELIMITER_HEADER]: "|" } }));
  await expect(generateEvalDraft(buildWriterRequest(DEFAULT_NOVEL))).rejects.toThrow("complete draft");
});

it("keeps upstream errors out of evaluation records", async () => {
  vi.stubGlobal("fetch", async () => { throw new Error("private error details"); });
  await expect(generateEvalDraft(buildWriterRequest(DEFAULT_NOVEL))).rejects.toThrow(/^The writer request failed\.$/);
});
