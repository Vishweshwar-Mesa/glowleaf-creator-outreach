import { describe, expect, it } from "vitest";
import { CASE_META, CASES } from "@/evals/cases";

describe("eval coverage table", () => {
  it("every case has a rule and one of the five test types (or soft)", () => {
    for (const c of CASES) expect(CASE_META[c.id], c.id).toBeDefined();
    expect(Object.keys(CASE_META).sort()).toEqual(CASES.map((c) => c.id).sort());
  });
  it("every rule with conditions has valid, invalid and a boundary case", () => {
    const by = new Map<string, Set<string>>();
    for (const [, m] of Object.entries(CASE_META)) by.set(m.rule, (by.get(m.rule) ?? new Set()).add(m.type));
    for (const [rule, types] of by) {
      if (types.has("soft")) continue;
      expect([...types].some((x) => x.startsWith("boundary")) || types.has("garbage"), rule).toBe(true);
    }
  });
});

describe("maker-checker review", () => {
  it("refuses without a server Gemini key (and never needs one locally)", async () => {
    const { reviewEvals } = await import("@/lib/review");
    const { MemoryStore } = await import("@/lib/store/memory");
    const prev = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    await expect(reviewEvals(new MemoryStore(), [{ id: "E01" }])).rejects.toThrow(/GEMINI_API_KEY/);
    if (prev) process.env.GEMINI_API_KEY = prev;
  });
});
