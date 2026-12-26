import { describe, expect, it } from "vitest";
import { heldTogether, wordsHeldTogether } from "#src/components/joined-letters.ts";

/** The joiner drawn as a line, to see where it stands. */
const seen = (text: string) => [...heldTogether(text)].map((one) => (one === "\u200D" ? "-" : one));

describe("Arabic words Android may cut", () => {
  it("hold every letter that joins the next one", () => {
    expect(seen("بالرياض").join(" ")).toBe("ب - ا ل - ر ي - ا ض");
    expect(seen("مسؤول").join(" ")).toBe("م - س - ؤ و ل");
  });
  it("keep a letter before ء, the one shape of لا and the last letter as they are", () => {
    expect(seen("شيء").join(" ")).toBe("ش - ي ء");
    expect(seen("الأول").join(" ")).toBe("ا ل أ و ل");
    expect(seen("كلام").join(" ")).toBe("ك - ل ا م");
  });
  it("leave the marks with their letter", () => {
    expect(seen("قُبّة").join("")).toBe("قُ-بّ-ة");
    expect(seen("الأهلًا").join("")).toBe("الأه-لًا");
  });
  it("change nothing in other writing", () => {
    expect(heldTogether("Riyadh Lantern Trail 3/8")).toBe("Riyadh Lantern Trail 3/8");
  });
  it("reach the words among other parts of a line", () => {
    expect(wordsHeldTogether("بر", 1)).toBe("ب\u200Dر");
    expect(wordsHeldTogether(["بر", 3, null], 2)).toEqual(["ب\u200Dر", 3]);
    expect(wordsHeldTogether(undefined, 1)).toBeUndefined();
  });
  it("stay as they came in a text that is never cut", () => {
    expect(wordsHeldTogether("بر", undefined)).toBe("بر");
    expect(wordsHeldTogether("بر", 0)).toBe("بر");
  });
});
