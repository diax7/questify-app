import { describe, expect, it } from "vitest";
import { findsName } from "#src/components/finds-name.ts";

describe("findsName", () => {
  it("finds everything while nothing is typed", () => {
    expect(findsName("", ["Riyadh", "الرياض"])).toBe(true);
    expect(findsName("  ", ["Riyadh"])).toBe(true);
  });

  it("finds a name in either language, however its letters are typed", () => {
    expect(findsName("riy", ["Riyadh", "الرياض"])).toBe(true);
    expect(findsName("رياض", ["Riyadh", "الرياض"])).toBe(true);
    expect(findsName("مكه", ["Makkah", "مكة المكرمة"])).toBe(true);
    expect(findsName("ابها", ["Abha", "أبها"])).toBe(true);
    expect(findsName("jed", ["Riyadh", "الرياض"])).toBe(false);
  });
});
