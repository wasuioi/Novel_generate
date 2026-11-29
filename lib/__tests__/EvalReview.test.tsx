import { useState } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import EvalReview from "@/components/EvalReview";
import type { EvalRun } from "@/lib/eval";

function experiment(): EvalRun {
  const models = ["secret/alpha", "secret/beta"];
  return {
    version: 1, id: "run", createdAt: 0, revision: 0, messages: [],
    config: { name: "test", targetChars: 4000, repeats: 1, models, cases: [
      { title: "ตอนจบ", world: "เมืองร้าง", prior: ["ตอนหนึ่ง"], prompt: "เขียนบทอำลา", checklist: "ห้ามลืมแหวน" },
    ] },
    drafts: models.map((model, i) => ({
      id: String(i), caseIndex: 0, repeat: 1, model, status: "done", maxTokens: 2000,
      text: `ฉบับทดสอบ ${i}`, actualUsd: i === 0 ? 0 : undefined, estimatedUsd: i === 1 ? 0.12 : undefined,
      elapsedMs: i === 0 ? 1200 : undefined,
      rating: { scores: i === 0 ? [4, 5, 4, 0] : [3, 3, 3, 3], errors: "สลับชื่อ", quote: "ลาก่อน" },
    })),
    pairs: [{ a: "1", b: "0" }],
  };
}

function Harness({ initial }: { initial: EvalRun }) {
  const [run, setRun] = useState(initial);
  return <EvalReview run={run} onChange={setRun}/>;
}

describe("EvalReview", () => {
  it("keeps identities and telemetry hidden through partial ratings and reveals the correct verdict", () => {
    const { container } = render(<Harness initial={experiment()}/>);
    const card = within(screen.getByRole("region", { name: "ฉบับ B" }));
    expect(card.getByText("ฉบับทดสอบ 0")).toBeVisible();
    expect(container.innerHTML).not.toMatch(/secret\/|0\.12|ยอดจริง|วินาที/);
    fireEvent.change(screen.getByLabelText("เหตุผลที่เลือก"), { target: { value: "เสียงตัวละครชัด" } });
    fireEvent.click(screen.getByLabelText("ใช้ B"));
    expect(container.innerHTML).not.toContain("secret/");
    fireEvent.change(card.getByLabelText("การทำตามเจตนาของตอน"), { target: { value: "5" } });
    expect(container.innerHTML).not.toContain("secret/");
    expect(screen.getByText("ประเมินแล้ว 1 จาก 1 คู่")).toBeVisible();
    fireEvent.change(screen.getByLabelText("เหตุผลที่เลือก"), { target: { value: "เสียงตัวละครชัดมาก" } });
    fireEvent.click(screen.getByRole("button", { name: "เปิดชื่อโมเดลและดูผล" }));
    const winner = screen.getByRole("heading", { name: "secret/alpha" }).parentElement!;
    expect(within(winner).getByText(/ชนะ 1 · แพ้ 0/)).toBeVisible();
    const minutes = within(winner).getByRole("spinbutton");
    fireEvent.change(minutes, { target: { value: "7.5" } });
    expect(minutes).toHaveValue(7.5);
    expect(within(winner).getByText(/ยอดจริง \$0/)).toBeVisible();
    expect(screen.getByText(/ประมาณการ \$0.12/)).toBeVisible();
    expect(screen.getByText(/เหตุผล — เสียงตัวละครชัด/)).toBeVisible();
  });

  it("resumes at the first unfinished pair", () => {
    const run = experiment();
    run.drafts[0].rating!.scores[3] = 5;
    run.pairs[0].choice = "tie";
    run.drafts.push(...run.drafts.map(d => ({ ...d, repeat: 2, id: d.id + "r2" })));
    run.pairs.push({ a: "0r2", b: "1r2" });
    render(<Harness initial={run}/>);
    expect(screen.getByLabelText("คู่ที่")).toHaveValue("1");
    expect(screen.getByText("ประเมินแล้ว 1 จาก 2 คู่")).toBeVisible();
  });

  it("waits for a verdict even when scores are complete", () => {
    const run = experiment();
    run.drafts[0].rating!.scores[3] = 5;
    const { container } = render(<Harness initial={run}/>);
    expect(container.innerHTML).not.toContain("secret/");
    fireEvent.click(screen.getByLabelText("ยังไม่อยากใช้ทั้งคู่"));
    fireEvent.click(screen.getByRole("button", { name: "เปิดชื่อโมเดลและดูผล" }));
    expect(screen.getAllByText(/ชนะ 0 · แพ้ 0 · สูสี 0 · ยังไม่อยากใช้ทั้งคู่ 1/)).toHaveLength(2);
  });
});
