import { describe, expect, it } from "vitest";
import { findsText, plainText } from "#src/lib/find-text.ts";

describe("looking for a text", () => {
  it("reads both languages the way they are typed", () => {
    expect(plainText("  Ünique   Café ")).toBe("unique cafe");
    expect(plainText("مُهمّــة")).toBe("مهمه");
    expect(plainText("إلى أحمد")).toBe("الي احمد");
  });

  it("finds every word in any order, in any of the texts", () => {
    expect(findsText("quiz lantern", ["Lantern quiz", null])).toBe(true);
    expect(findsText("لغز فانوس", ["Lantern quiz", "لُغز الفانوس"])).toBe(true);
    expect(findsText("quiz camel", ["Lantern quiz"])).toBe(false);
  });

  it("finds everything with nothing typed", () => {
    expect(findsText("  ", ["Lantern quiz"])).toBe(true);
    expect(findsText("", [])).toBe(true);
  });
});
