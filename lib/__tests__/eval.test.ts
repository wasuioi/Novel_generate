// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { createEval, exportEval, generateRemaining, type EvalConfig, type EvalRun } from "../eval";
import { COST_DELIMITER_HEADER } from "../agents/streamMeta";
import type { buildWriterRequest } from "../writerRequest";

afterEach(() => vi.unstubAllGlobals());

it("snapshots nine requests, resumes only failures, and preserves blind pairs in credential-free JSON", async () => {
  const config: EvalConfig = {
    name: "ทดสอบ", models: ["google/gemini-4-argon", "qwen/qwen4-max", "anthropic/claude-opus-5.5"], repeats: 1, targetChars: 1200,
    cases: [1, 2, 3].map(i => ({ title: String(i), world: "โลก " + i, prompt: "ฉาก " + i,
      prior: ["ต้นฉบับ " + i], checklist: "REVIEW_ONLY" })),
  };
  const sent: ReturnType<typeof buildWriterRequest>[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    expect(url).toBe("/api/generate");
    sent.push(JSON.parse(String(init.body)));
    if (sent.length === 2) return new Response("credential-from-error", { status: 503 });
    return new Response('ร่าง#meta#{"finishReason":"stop","errored":false,"actualUsd":0.01}', {
      headers: { [COST_DELIMITER_HEADER]: "#meta#" },
    });
  }));
  let run = createEval(config);
  const pairs = structuredClone(run.pairs);
  config.cases[0].prior[0] = "แก้ภายหลัง";
  expect(sent).toHaveLength(0);
  await generateRemaining(run, next => { run = next; });
  expect(sent).toHaveLength(9);
  expect(run.drafts.filter(d => d.status === "done")).toHaveLength(8);
  run = JSON.parse(exportEval(run)) as EvalRun;
  expect(run.pairs).toEqual(pairs);
  await generateRemaining(run, next => { run = next; });
  await generateRemaining(run, next => { run = next; });
  expect(sent).toHaveLength(10);
  expect(sent[9]).toEqual(sent[1]);
  expect(run.drafts.filter(d => d.status === "done")).toHaveLength(9);
  expect(run.pairs).toHaveLength(9);
  const combinations = new Set<string>();
  for (const pair of run.pairs) {
    const a = run.drafts.find(d => d.id === pair.a)!;
    const b = run.drafts.find(d => d.id === pair.b)!;
    expect([a.caseIndex, a.repeat]).toEqual([b.caseIndex, b.repeat]);
    expect(a.model).not.toBe(b.model);
    combinations.add([a.id, b.id].sort().join("/"));
  }
  expect(combinations.size).toBe(9);
  for (let i = 0; i < 3; i++) {
    const requests = sent.slice(i * 3, i * 3 + 3);
    for (const request of requests) {
      expect(request.messages).toEqual(requests[0].messages);
      expect(request.messages[0].content).toContain("ต้นฉบับ " + (i + 1));
      expect(request.messages[1].content).toContain("1200");
      expect(request.maxTokens).toBe(2400);
      expect(JSON.stringify(request)).not.toContain("REVIEW_ONLY");
    }
  }
  const withSecret = { ...run, apiKey: "credential-from-config" };
  expect(exportEval(withSecret)).not.toContain("credential-");
});
