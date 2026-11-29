import { DEFAULT_NOVEL, type Message } from "./types";
import { MODEL_SLUGS, usesDefaultTemperature } from "./models";
import { buildWriterRequest, generateEvalDraft } from "./writerRequest";

export type EvalCase = { title: string; world: string; prior: string[]; prompt: string; checklist: string };
export type EvalConfig = { name: string; models: string[]; repeats: number; targetChars: number; cases: EvalCase[] };
export type EvalDraft = {
  id: string; caseIndex: number; repeat: number; model: string;
  maxTokens: number; temperature?: number;
  status: "pending" | "running" | "failed" | "done";
  text?: string; elapsedMs?: number; actualUsd?: number; estimatedUsd?: number;
  promptTokens?: number; completionTokens?: number;
  rating?: { scores: number[]; errors: string; quote: string; minutes?: number };
};
export type EvalPair = { a: string; b: string; choice?: "a" | "b" | "tie" | "neither"; reason?: string };
export type EvalRun = {
  version: 1; id: string; createdAt: number; revision: number; revealed?: boolean; config: EvalConfig;
  messages: Message[][]; drafts: EvalDraft[]; pairs: EvalPair[];
};

export function createEval(config: EvalConfig): EvalRun {
  const snapshot = structuredClone(config);
  const { models, repeats, targetChars, cases } = snapshot;
  if (models.length < 2 || models.length > 4 || new Set(models).size !== models.length ||
      models.some(model => !MODEL_SLUGS.includes(model)) || !Number.isSafeInteger(repeats) ||
      repeats < 1 || !Number.isSafeInteger(targetChars) || targetChars < 1 ||
      !cases.length || cases.some(c => !c.title.trim() || !c.prompt.trim())) {
    throw new Error("กรุณาตรวจโมเดล จำนวนรอบ ความยาว และโจทย์");
  }
  const drafts: EvalDraft[] = [];
  const pairs: EvalPair[] = [];
  const messages = cases.map((c, caseIndex) => {
    const request = buildWriterRequest({
      ...DEFAULT_NOVEL, storyContext: c.world,
      settings: { ...DEFAULT_NOVEL.settings, targetChars },
      draft: { ...DEFAULT_NOVEL.draft, prompt: c.prompt },
      chapters: c.prior.filter(text => text.trim()).map((content, i) => ({
        content, id: String(i), title: `ตอนที่ ${i + 1}`, prompt: "", summary: "", createdAt: 0,
      })),
    });
    for (let repeat = 1; repeat <= repeats; repeat++) {
      const group: string[] = [];
      for (const model of models) {
        const id = crypto.randomUUID();
        drafts.push({ id, caseIndex, repeat, model, status: "pending", maxTokens: request.maxTokens,
          temperature: usesDefaultTemperature(model) ? undefined : request.temperature });
        for (const other of group) {
          pairs.push(Math.random() < 0.5 ? { a: other, b: id } : { a: id, b: other });
        }
        group.push(id);
      }
    }
    return request.messages;
  });
  for (let i = pairs.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pairs[i], pairs[j]] = [pairs[j], pairs[i]];
  }
  return { version: 1, id: crypto.randomUUID(), createdAt: Date.now(), revision: 0,
    config: snapshot, messages, drafts, pairs };
}

// The caller holds the per-experiment lock. Persist before and after every request.
export async function generateRemaining(run: EvalRun, save: (next: EvalRun) => void,
  generate = generateEvalDraft) {
  let current = run;
  function update(id: string, changes: Partial<EvalDraft>) {
    current = { ...current, drafts: current.drafts.map(d => d.id === id ? { ...d, ...changes } : d) };
    save(current);
  }
  for (const draft of run.drafts) {
    if (draft.status === "done") continue;
    update(draft.id, { status: "running" });
    let result: Awaited<ReturnType<typeof generate>>;
    try {
      result = await generate({ model: draft.model, maxTokens: draft.maxTokens,
        temperature: draft.temperature ?? DEFAULT_NOVEL.settings.temperature,
        messages: run.messages[draft.caseIndex] });
    } catch {
      update(draft.id, { status: "failed" });
      continue;
    }
    update(draft.id, { status: "done", ...result });
  }
}

// Only serialise the experiment schema, never fetch options, headers or provider responses.
export function exportEval(run: EvalRun) {
  const fields = ["version","id","createdAt","revision","revealed","config","name","models","repeats","targetChars",
    "cases","title","world","prior","prompt","checklist","messages","role","content","drafts","caseIndex",
    "repeat","model","maxTokens","temperature","status","text","elapsedMs","actualUsd","estimatedUsd",
    "promptTokens","completionTokens","rating","scores","errors","quote","minutes","pairs","a","b","choice","reason"];
  return JSON.stringify(run, fields, 2);
}
