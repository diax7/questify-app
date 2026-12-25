import { describe, expect, it } from "vitest";
import { answersFor, firstMissing } from "#src/join/answers.ts";
import type { JoinField } from "#src/join/join-api.ts";

const FIELDS: JoinField[] = [
  { id: "a", kind: "full_name", label: { ar: null, en: null }, required: false, options: null },
  { id: "b", kind: "company", label: { ar: null, en: null }, required: true, options: null },
  { id: "c", kind: "custom", label: { ar: "القسم", en: null }, required: true, options: null },
];

describe("the card's answers", () => {
  it("points at the first required field left empty, in the card's order", () => {
    expect(firstMissing(FIELDS, {})).toBe("b");
    expect(firstMissing(FIELDS, { b: "  " })).toBe("b");
    expect(firstMissing(FIELDS, { b: "Acme" })).toBe("c");
    expect(firstMissing(FIELDS, { b: "Acme", c: "Women" })).toBeUndefined();
    expect(firstMissing([], {})).toBeUndefined();
  });

  it("sends this card's fields only, trimmed, without the empty ones", () => {
    expect(answersFor(FIELDS, { a: "  ", b: " Acme ", c: "Women", stale: "x" })).toEqual({
      b: "Acme",
      c: "Women",
    });
  });
});
