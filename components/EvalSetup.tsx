"use client";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Textarea";
import type { EvalCase, EvalConfig } from "@/lib/eval";
import { MODEL_OPTIONS } from "@/lib/models";

const inputClass = "block w-full rounded border border-zinc-700 bg-zinc-900 px-3 py-2 focus:border-emerald-500";
const panelClass = "space-y-4 rounded-lg border border-zinc-800 p-5";
const labelClass = "block space-y-1 text-sm";

function newCase(): EvalCase {
  return { title: "", world: "", prior: [], prompt: "", checklist: "" };
}

export default function EvalSetup({ onStart }: { onStart: (config: EvalConfig) => void }) {
  const [name, setName] = useState("");
  const [models, setModels] = useState(MODEL_OPTIONS.slice(0, 2).map(option => option.value));
  const [cases, setCases] = useState<EvalCase[]>(() => [newCase()]);
  const [repeats, setRepeats] = useState("1");
  const [targetChars, setTargetChars] = useState("6000");
  const [error, setError] = useState("");
  const requestCount = models.length * cases.length * Number(repeats);

  function editCase(index: number, patch: Partial<EvalCase>) {
    setCases(items => items.map((item, i) => i === index ? { ...item, ...patch } : item));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return setError("กรุณาตั้งชื่อชุดประเมิน");
    if (models.length < 2 || models.length > 4) return setError("กรุณาเลือกโมเดล 2 ถึง 4 รุ่น");
    const cleaned = cases.map(item => ({
      title: item.title.trim(), world: item.world.trim(), prompt: item.prompt.trim(),
      checklist: item.checklist.trim(), prior: item.prior.map(text => text.trim()).filter(Boolean),
    }));
    const invalid = cleaned.findIndex(item => !item.title || !item.prompt);
    if (invalid >= 0) return setError(`กรุณากรอกชื่อและคำสั่งเขียนของโจทย์ที่ ${invalid + 1}`);
    setError("");
    onStart({ name: name.trim(), cases: cleaned, models, repeats: Number(repeats), targetChars: Number(targetChars) });
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      <section className={panelClass}>
        <label className={labelClass}><span>ชื่อชุดประเมิน</span>
          <input required className={inputClass} value={name} onChange={e => setName(e.target.value)} placeholder="เช่น การเล่าเรื่องสืบสวน" />
        </label>
        <fieldset>
          <legend className="mb-2 text-sm">โมเดลที่ต้องการเปรียบเทียบ (เลือก 2–4 รุ่น)</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {MODEL_OPTIONS.map(option => {
              const checked = models.includes(option.value);
              return <label key={option.value} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={checked} disabled={!checked && models.length >= 4}
                  onChange={() => setModels(current => checked ? current.filter(id => id !== option.value) : [...current, option.value])} />
                {option.label}
              </label>;
            })}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={labelClass}><span>จำนวนรอบต่อโมเดลต่อโจทย์</span>
            <input required type="number" min="1" step="1" className={inputClass} value={repeats} onChange={e => setRepeats(e.target.value)} />
          </label>
          <label className={labelClass}><span>ความยาวเป้าหมาย (ตัวอักษร)</span>
            <input required type="number" min="1" step="1" className={inputClass} value={targetChars} onChange={e => setTargetChars(e.target.value)} />
          </label>
        </div>
      </section>
      {cases.map((item, index) => (
        <fieldset key={index} className={panelClass}>
          <legend className="px-2 font-semibold">โจทย์ที่ {index + 1}</legend>
          <label className={labelClass}><span>ชื่อโจทย์</span>
            <input required className={inputClass} value={item.title} onChange={e => editCase(index, { title: e.target.value })} />
          </label>
          <label className={labelClass}><span>ข้อมูลโลกและตัวละคร</span>
            <Textarea rows={3} value={item.world} onChange={e => editCase(index, { world: e.target.value })} />
          </label>
          <div className="space-y-2">
            <p className="text-sm">บทก่อนหน้า (ถ้ามี)</p>
            {item.prior.every(text => !text.trim()) && <p className="text-sm text-zinc-400">ยังไม่มีบทก่อนหน้า โมเดลจะได้รับเฉพาะบริบทและคำสั่งของโจทย์นี้</p>}
            {item.prior.map((chapter, i) => (
              <div key={i} className="space-y-1">
                <label className={labelClass}><span>บทก่อนหน้าที่ {i + 1}</span>
                  <Textarea rows={3} placeholder="วางเนื้อหาหนึ่งบทต่อช่อง" value={chapter}
                    onChange={e => editCase(index, { prior: item.prior.map((text, j) => i === j ? e.target.value : text) })} />
                </label>
                <Button type="button" variant="ghost" onClick={() => editCase(index, { prior: item.prior.filter((_, j) => i !== j) })}>ลบบทก่อนหน้าที่ {i + 1}</Button>
              </div>
            ))}
            <Button type="button" variant="secondary" onClick={() => editCase(index, { prior: [...item.prior, ""] })}>เพิ่มบทก่อนหน้า</Button>
          </div>
          <label className={labelClass}><span>คำสั่งเขียน</span>
            <Textarea required rows={4} value={item.prompt} placeholder="ระบุฉากที่ต้องการให้ทุกโมเดลเขียน" onChange={e => editCase(index, { prompt: e.target.value })} />
          </label>
          <label className={labelClass}><span>รายการตรวจสำหรับผู้ประเมิน</span>
            <Textarea rows={3} value={item.checklist} placeholder="เช่น ตัวละครใช้สรรพนามสอดคล้องกับบทก่อนหน้า" onChange={e => editCase(index, { checklist: e.target.value })} />
          </label>
          {cases.length > 1 && <Button type="button" variant="ghost" onClick={() => setCases(current => current.filter((_, i) => i !== index))}>ลบโจทย์ที่ {index + 1}</Button>}
        </fieldset>
      ))}
      <Button type="button" variant="secondary" onClick={() => setCases(current => [...current, newCase()])}>เพิ่มโจทย์</Button>
      <div className={panelClass}>
        <p aria-live="polite">จำนวนคำขอทั้งหมด <strong>{Number.isSafeInteger(requestCount) && requestCount > 0 ? requestCount : 0}</strong> ครั้ง</p>
        {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
        <Button type="submit">เริ่มประเมิน</Button>
      </div>
    </form>
  );
}
