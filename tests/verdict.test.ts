// tests/verdict.test.ts
import { describe, it, expect } from "vitest";
import { parseVerdict } from "@/lib/verdict";

describe("parseVerdict", () => {
  it("parses clean JSON", () => {
    const v = parseVerdict('{"agreements":[{"point":"p","detail":"d"}],"disagreements":[],"bottomLine":"b"}');
    expect(v.bottomLine).toBe("b");
    expect(v.agreements[0].point).toBe("p");
  });
  it("strips code fences", () => {
    const v = parseVerdict('```json\n{"agreements":[],"disagreements":[],"bottomLine":"x"}\n```');
    expect(v.bottomLine).toBe("x");
  });
  it("extracts the first JSON object from surrounding prose", () => {
    const v = parseVerdict('Here is the verdict: {"agreements":[],"disagreements":[],"bottomLine":"y"} Done.');
    expect(v.bottomLine).toBe("y");
  });
  it("falls back to a bottomLine-only verdict when JSON is unparseable", () => {
    const v = parseVerdict("the models mostly agreed on the plan");
    expect(v.agreements).toEqual([]);
    expect(v.disagreements).toEqual([]);
    expect(v.bottomLine).toContain("mostly agreed");
  });
  it("coerces missing arrays to empty", () => {
    const v = parseVerdict('{"bottomLine":"z"}');
    expect(v.agreements).toEqual([]);
    expect(v.disagreements).toEqual([]);
  });
});
