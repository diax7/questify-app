import { describe, expect, it } from "vitest";
import { readExclusions, refusedValue } from "#src/lib/exclusions.ts";

describe("the exclusion list", () => {
  it("reads the list, also an empty one, and nothing from another shape", () => {
    const entry = { id: "1", kind: "phone", value: "•••• 1234" };
    expect(readExclusions({ exclusions: [entry] })).toEqual([entry]);
    expect(readExclusions({ exclusions: [] })).toEqual([]);
    expect(readExclusions({ exclusions: null })).toBeUndefined();
    expect(readExclusions(null)).toBeUndefined();
  });

  it("knows a refusal of what was typed from any other", () => {
    expect(refusedValue({ code: "invalid_exclusion", details: { kind: "phone" } })).toBe(true);
    expect(refusedValue({ code: "exclusion_list_full" })).toBe(false);
    expect(refusedValue(undefined)).toBe(false);
  });
});
