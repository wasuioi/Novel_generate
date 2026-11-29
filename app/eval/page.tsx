"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import EvalSetup from "@/components/EvalSetup";
import EvalReview from "@/components/EvalReview";
import { createEval, exportEval, generateRemaining, type EvalConfig, type EvalRun } from "@/lib/eval";

const PREFIX = "novelgen:eval:v1:";
type Entry = { id: string; name: string; createdAt: number };

function readRun(id: string): EvalRun {
  const value = localStorage.getItem(PREFIX + id);
  if (!value) throw new Error("ไม่พบชุดทดลองในเบราว์เซอร์นี้");
  return JSON.parse(value);
}

function listRuns(): Entry[] {
  const entries = Object.keys(localStorage).filter(key => key.startsWith(PREFIX))
    .map(key => readRun(key.slice(PREFIX.length)))
    .map(({ id, config, createdAt }) => ({ id, name: config.name, createdAt }));
  return entries.sort((a, b) => b.createdAt - a.createdAt);
}

function download(run: EvalRun) {
  const url = URL.createObjectURL(new Blob([exportEval(run)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `novelgen-eval-${run.id}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function EvalPage() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [run, setRun] = useState<EvalRun>();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const active = useRef(false);
  const selected = useRef("");
  const [unsaved, setUnsaved] = useState(false);

  function select(id: string) {
    const value = id ? readRun(id) : undefined;
    selected.current = id;
    setRun(value);
    setUnsaved(false);
    setError("");
    const url = new URL(location.href);
    if (id) url.searchParams.set("set", id);
    else url.searchParams.delete("set");
    history.replaceState(null, "", url);
  }
  useEffect(() => {
    try {
      setEntries(listRuns());
      select(new URL(location.href).searchParams.get("set") ?? "");
    } catch { setError("เปิดข้อมูลชุดทดลองไม่ได้ กรุณาตรวจพื้นที่เก็บข้อมูลของเบราว์เซอร์"); }
    setReady(true);
    function refresh(event: StorageEvent) {
      if (!event.key?.startsWith(PREFIX)) return;
      setEntries(listRuns());
      if (!active.current && event.key === PREFIX + selected.current) setRun(readRun(selected.current));
    }
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, []);

  function persist(next: EvalRun) {
    try {
      localStorage.setItem(PREFIX + next.id, exportEval(next));
    } catch {
      setRun(next);
      setUnsaved(true);
      throw new Error("บันทึกในเบราว์เซอร์ไม่ได้ ดาวน์โหลด JSON เพื่อเก็บผลล่าสุดก่อนออก");
    }
    setRun(next);
  }

  async function generate(config?: EvalConfig) {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    setError("");
    try {
      const initial = config ? createEval(config) : run!;
      await navigator.locks.request(PREFIX + initial.id, { ifAvailable: true }, async lock => {
        if (!lock) throw new Error("ชุดทดลองนี้กำลังทำงานในอีกแท็บ");
        if (config) {
          persist(initial);
          select(initial.id);
          setEntries(listRuns());
        }
        const saved = readRun(initial.id);
        let revision = saved.revision;
        await generateRemaining(saved, next => persist({ ...next, revision: ++revision }));
      });
    } catch (e) { setError(e instanceof Error ? e.message : "เริ่มทดลองไม่ได้"); }
    finally { active.current = false; setBusy(false); }
  }

  function review(next: EvalRun) {
    try {
      if (readRun(next.id).revision !== next.revision) {
        setRun(readRun(next.id));
        throw new Error("อีกแท็บแก้ผลประเมินแล้ว กรุณาตรวจข้อมูลล่าสุด");
      }
      persist({ ...next, revision: next.revision + 1 });
    } catch (e) { setError(e instanceof Error ? e.message : "บันทึกไม่ได้"); }
  }
  const done = run?.drafts.filter(d => d.status === "done").length ?? 0;
  return <main className="mx-auto max-w-6xl space-y-5 p-5 text-zinc-100">
    <Link href="/" className="text-emerald-300">← กลับไปเขียนนิยาย</Link>
    <h1 className="text-3xl font-semibold">ทดลองโมเดลเขียนนิยายไทย</h1>
    {error && <p role="alert" className="text-amber-300">{error}</p>}
    {ready && <label>ชุดทดลอง <select className="rounded bg-zinc-800 p-2" disabled={busy || unsaved}
      value={run?.id ?? ""} onChange={e => select(e.target.value)}>
      <option value="">สร้างชุดทดลองใหม่</option>
      {entries.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
    </select></label>}
    {ready && !run && <EvalSetup onStart={generate} />}
    {run && <>
      <h2 className="text-xl">{run.config.name}</h2>
      <p aria-live="polite">สร้างร่างสำเร็จ {done} / {run.drafts.length}</p>
      {done < run.drafts.length && !busy && !unsaved && <button className="rounded bg-emerald-800 p-2"
        onClick={() => generate()}>สร้างต่อเฉพาะรายการที่พลาดหรือยังไม่เสร็จ ({run.drafts.length - done})</button>}
      {done === run.drafts.length && <EvalReview key={run.id} run={run} onChange={review} />}
      {(unsaved || run.revealed) &&
        <button className="rounded border border-zinc-600 p-2" onClick={() => download(run)}>ดาวน์โหลดชุดทดลองและผลเป็น JSON</button>}
    </>}
  </main>;
}
