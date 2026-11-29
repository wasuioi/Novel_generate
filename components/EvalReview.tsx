"use client";

import { useState } from "react";
import type { EvalDraft, EvalPair, EvalRun } from "@/lib/eval";

type Rating = NonNullable<EvalDraft["rating"]>;
const criteria = ["ความอ่านง่าย", "ภาษาไทยและบทสนทนา", "อารมณ์และเคมี", "การทำตามเจตนาของตอน"];
const choices = { a: "ใช้ A", b: "ใช้ B", tie: "สูสี", neither: "ยังไม่อยากใช้ทั้งคู่" } as const;
const field = "block w-full mt-1 rounded border border-neutral-700 bg-neutral-950 p-2";
const panel = "space-y-4 rounded-lg border border-neutral-700 p-4";
const noData = "ไม่มีข้อมูล";

function rated(draft: EvalDraft) {
  return criteria.every((_, i) => {
    const score = draft.rating?.scores[i];
    return score != null && Number.isInteger(score) && score >= 1 && score <= 5;
  });
}

function DraftCard({ side, draft, save }: { side: string; draft: EvalDraft; save: (rating: Rating) => void }) {
  const rating = draft.rating ?? { scores: [0, 0, 0, 0], errors: "", quote: "" };
  function setScore(index: number, score: number) {
    const scores = [...rating.scores];
    scores[index] = score;
    save({ ...rating, scores });
  }
  return <section className={panel} aria-label={`ฉบับ ${side}`}>
    <h3 className="text-xl font-semibold">ฉบับ {side}</h3>
    <div className="whitespace-pre-wrap break-words leading-8 font-serif">{draft.text}</div>
    <fieldset className="space-y-2 border-t border-neutral-700 pt-3">
      <legend>คะแนน 1–5 (5 ดีที่สุด)</legend>
      {criteria.map((name, i) => <label className="flex items-center justify-between gap-2" key={name}>{name}
        <select className="rounded bg-neutral-800 p-1" value={rating.scores[i] || ""} onChange={e => setScore(i, Number(e.target.value))}>
          <option value="">ยังไม่ให้คะแนน</option>
          {[1, 2, 3, 4, 5].map(n => <option key={n}>{n}</option>)}
        </select>
      </label>)}
    </fieldset>
    <label className="block">ข้อผิดพลาดที่พบ<textarea className={field} value={rating.errors} onChange={e => save({ ...rating, errors: e.target.value })}/></label>
    <label className="block">ข้อความอ้างอิงจากฉบับนี้<textarea className={field} value={rating.quote} onChange={e => save({ ...rating, quote: e.target.value })}/></label>
    <label className="block">เวลาเกลางาน (นาที ถ้ามี)<input type="number" min="0" step="any" className={field} value={rating.minutes ?? ""} onChange={e => save({ ...rating, minutes: e.target.value === "" ? undefined : Math.max(0, e.target.valueAsNumber) })}/></label>
  </section>;
}

function cost(draft: EvalDraft) {
  if (draft.actualUsd != null) return `ยอดจริง $${draft.actualUsd}`;
  if (draft.estimatedUsd != null) return `ประมาณการ $${draft.estimatedUsd}`;
  return noData;
}

function Summary({ run, save }: { run: EvalRun; save: (id: string, rating: Rating) => void }) {
  const byId = new Map(run.drafts.map(d => [d.id, d]));
  return <section className="space-y-5">
    <h2 className="text-xl font-semibold">ผลการประเมินแยกตามโจทย์</h2>
    <p>ประเมินแล้ว {run.pairs.length} จาก {run.pairs.length} คู่</p>
    {run.config.cases.map((c, index) => {
      const drafts = run.drafts.filter(d => d.caseIndex === index);
      const pairs = run.pairs.filter(p => byId.get(p.a)?.caseIndex === index);
      return <article className={panel} key={index}><h3 className="text-lg font-semibold">{c.title}</h3>
        {run.config.models.map(model => {
          const tally = { win: 0, loss: 0, tie: 0, neither: 0 };
          for (const p of pairs) {
            const a = byId.get(p.a)?.model, b = byId.get(p.b)?.model;
            if ((a !== model && b !== model) || !p.choice) continue;
            if (p.choice === "tie" || p.choice === "neither") tally[p.choice]++;
            else if ((p.choice === "a" ? a : b) === model) tally.win++;
            else tally.loss++;
          }
          return <div className="space-y-2" key={model}><h4 className="font-semibold break-all">{model}</h4>
            <p>ชนะ {tally.win} · แพ้ {tally.loss} · สูสี {tally.tie} · ยังไม่อยากใช้ทั้งคู่ {tally.neither}</p>
            {drafts.filter(d => d.model === model).map(d => <div key={d.id} className="border-l-2 border-neutral-600 pl-3 space-y-1">
              <strong>รอบที่ {d.repeat}</strong>
              <p>{criteria.map((name, i) => `${name} ${d.rating?.scores[i] ?? "–"}/5`).join(" · ")}</p>
              <p>ค่าใช้จ่าย {cost(d)} · เวลาสร้าง {d.elapsedMs == null ? noData : `${(d.elapsedMs / 1000).toLocaleString("th-TH")} วินาที`}</p>
              <label className="block">เวลาเกลางาน (นาที ถ้ามี)<input type="number" min="0" step="any" className={field} value={d.rating?.minutes ?? ""} onChange={e => {
                if (d.rating) save(d.id, { ...d.rating, minutes: e.target.value === "" ? undefined : Math.max(0, e.target.valueAsNumber) });
              }}/></label>
              <p className="whitespace-pre-wrap">ข้อผิดพลาดที่พบ — {d.rating?.errors || "ไม่ได้บันทึก"}</p>
              <p className="whitespace-pre-wrap">ข้อความอ้างอิง — {d.rating?.quote || "ไม่ได้บันทึก"}</p>
            </div>)}
          </div>;
        })}
        <h4 className="font-semibold">ผลการตัดสินแต่ละคู่</h4>
        {pairs.map(p => <p className="whitespace-pre-wrap" key={p.a + ":" + p.b}>
          รอบที่ {byId.get(p.a)?.repeat} · A {byId.get(p.a)?.model} / B {byId.get(p.b)?.model} · {p.choice && choices[p.choice]} · เหตุผล — {p.reason || "ไม่ได้บันทึก"}
        </p>)}
      </article>;
    })}
  </section>;
}

export default function EvalReview({ run, onChange }: { run: EvalRun; onChange: (run: EvalRun) => void }) {
  const ratedIds = new Set(run.drafts.filter(rated).map(d => d.id));
  const completed = run.pairs.map(p => Boolean(p.choice && ratedIds.has(p.a) && ratedIds.has(p.b)));
  const done = completed.filter(Boolean).length;
  const ready = done === run.pairs.length && ratedIds.size === run.drafts.length;
  const [index, setIndex] = useState(() => Math.max(0, completed.indexOf(false)));
  const position = Math.min(index, run.pairs.length - 1);
  const pair = run.pairs[position];
  if (!pair) return <p>ยังไม่มีคู่สำหรับประเมิน</p>;
  if (run.revealed && ready) return <Summary run={run} save={save}/>;
  const a = run.drafts.find(d => d.id === pair.a);
  const b = run.drafts.find(d => d.id === pair.b);
  if (!a || !b) return <p>ข้อมูลฉบับสำหรับคู่นี้ไม่ครบ</p>;
  const c = run.config.cases[a.caseIndex];
  function updatePair(changes: Partial<EvalPair>) {
    onChange({ ...run, pairs: run.pairs.map((p, i) => i === position ? { ...p, ...changes } : p) });
  }
  function save(id: string, rating: Rating) {
    onChange({ ...run, drafts: run.drafts.map(d => d.id === id ? { ...d, rating } : d) });
  }
  return <section className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl font-semibold">อ่านเทียบแบบปิดชื่อ</h2>
      <label>คู่ที่ <select value={position} className="rounded bg-neutral-800 p-2" onChange={e => setIndex(Number(e.target.value))}>
        {run.pairs.map((_, i) => <option key={i} value={i}>{i + 1} / {run.pairs.length}{completed[i] ? " · ประเมินแล้ว" : ""}</option>)}
      </select></label>
    </div>
    <p aria-live="polite">ประเมินแล้ว {done} จาก {run.pairs.length} คู่</p>
    <section className={panel}><h3 className="font-semibold">{c.title}</h3>
      <p className="whitespace-pre-wrap"><strong>โจทย์การเขียน</strong>{"\n"}{c.prompt}</p>
      <p className="whitespace-pre-wrap"><strong>รายการตรวจ</strong>{"\n"}{c.checklist}</p>
      <details><summary className="cursor-pointer">อ่านข้อมูลโลกและตอนก่อนหน้า</summary>
        <div className="whitespace-pre-wrap space-y-3 pt-2"><p>{c.world}</p>
          {c.prior.map((t, i) => <p key={i}><strong>ตอนก่อนหน้าที่ {i + 1}</strong>{"\n"}{t}</p>)}
        </div>
      </details>
    </section>
    <div className="grid gap-4 lg:grid-cols-2"><DraftCard side="A" draft={a} save={r => save(a.id, r)}/><DraftCard side="B" draft={b} save={r => save(b.id, r)}/></div>
    <fieldset className={panel}><legend>ผลการอ่านเทียบ</legend>
      <label className="block">เหตุผลที่เลือก<textarea className={field} value={pair.reason ?? ""} onChange={e => updatePair({ reason: e.target.value })}/></label>
      <div className="flex flex-wrap gap-3">{(Object.keys(choices) as (keyof typeof choices)[]).map(key =>
        <label key={key}><input type="radio" name="draft-choice" checked={pair.choice === key} onChange={() => updatePair({ choice: key })}/> {choices[key]}</label>
      )}</div>
    </fieldset>
    <button type="button" disabled={!ready} className="rounded bg-neutral-700 px-4 py-2 disabled:opacity-40" onClick={() => onChange({ ...run, revealed: true })}>เปิดชื่อโมเดลและดูผล</button>
  </section>;
}
