import { render, screen, fireEvent, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import EvalSetup from "@/components/EvalSetup";
import { MODEL_OPTIONS } from "@/lib/models";

it("counts the configured requests and submits both cases only on start", () => {
  const onStart = vi.fn();
  render(<EvalSetup onStart={onStart} />);
  const fill = (element: HTMLElement, value: string) => fireEvent.change(element, { target: { value } });
  fill(screen.getByLabelText("ชื่อชุดประเมิน"), "ชุดทดสอบ");
  fill(screen.getByLabelText("จำนวนรอบต่อโมเดลต่อโจทย์"), "2");
  fireEvent.click(screen.getByLabelText(MODEL_OPTIONS[2].label));
  fireEvent.click(screen.getByRole("button", { name: "เพิ่มโจทย์" }));
  for (let i = 1; i <= 2; i++) {
    const fields = within(screen.getByRole("group", { name: `โจทย์ที่ ${i}` }));
    fill(fields.getByLabelText("ชื่อโจทย์"), `โจทย์ ${i}`);
    fill(fields.getByLabelText("คำสั่งเขียน"), `เขียนฉาก ${i}`);
    fireEvent.click(fields.getByRole("button", { name: "เพิ่มบทก่อนหน้า" }));
    expect(fields.getByText(/ยังไม่มีบทก่อนหน้า/)).toBeInTheDocument();
    if (i === 1) {
      fill(fields.getByLabelText("บทก่อนหน้าที่ 1"), "ตัวละครพบกัน");
      expect(fields.queryByText(/ยังไม่มีบทก่อนหน้า/)).toBeNull();
    }
  }
  expect(screen.getByText(/จำนวนคำขอทั้งหมด/)).toHaveTextContent("12 ครั้ง");
  expect(onStart).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "เริ่มประเมิน" }));
  expect(onStart).toHaveBeenCalledTimes(1);
  expect(onStart).toHaveBeenCalledWith({
    name: "ชุดทดสอบ", models: MODEL_OPTIONS.slice(0, 3).map(option => option.value),
    repeats: 2, targetChars: 6000,
    cases: [
      { title: "โจทย์ 1", world: "", prior: ["ตัวละครพบกัน"], prompt: "เขียนฉาก 1", checklist: "" },
      { title: "โจทย์ 2", world: "", prior: [], prompt: "เขียนฉาก 2", checklist: "" },
    ],
  });
});
