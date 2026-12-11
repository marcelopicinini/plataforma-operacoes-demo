import { describe, expect, it } from "vitest";
import { classeDoHrn, mesesEntre } from "@/lib/nr/regua";

describe("NR-12: classe de risco pelo HRN", () => {
  it.each([
    [null, null],
    [5, "baixo"],
    [10, "atencao"],
    [79.9, "atencao"],
    [80, "significativo"],
    [112.4, "significativo"],
    [112.5, "alto"],
    [500, "alto"],
  ])("HRN %s → %s", (hrn, classe) => {
    expect(classeDoHrn(hrn as number | null)).toBe(classe);
  });
  it("HRN inválido não vira classe", () => {
    expect(classeDoHrn(Number.NaN)).toBeNull();
  });
  it("conta meses completos entre duas datas", () => {
    expect(mesesEntre("2026-01-15", "2026-07-15")).toBe(6);
    expect(mesesEntre("2026-01-15", "2026-07-14")).toBe(5);
    expect(mesesEntre("2025-11-30", "2026-02-28")).toBe(2);
  });
});
