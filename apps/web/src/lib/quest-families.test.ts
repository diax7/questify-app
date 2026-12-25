import { QUEST_TYPE_NAMES } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { FAMILIES, KIND_NAMES, kindNamed, kindsByFamily } from "#src/lib/quest-families.ts";

describe("the families of quests", () => {
  it("hold every kind once", () => {
    const kinds = kindsByFamily(true).flatMap((family) => family.kinds);
    expect(kinds.toSorted()).toEqual(QUEST_TYPE_NAMES.toSorted());
  });

  it("offer a check-in at a spot only where the platform allows it", () => {
    const kinds = kindsByFamily(false).flatMap((family) => family.kinds);
    expect(kinds).toHaveLength(QUEST_TYPE_NAMES.length - 1);
    expect(kinds).not.toContain("location");
    expect(kindsByFamily(false).map(({ family }) => family)).toEqual([...FAMILIES]);
  });

  it("give every kind a short name of its own", () => {
    expect(Object.keys(KIND_NAMES).toSorted()).toEqual(QUEST_TYPE_NAMES.toSorted());
    expect(new Set(Object.values(KIND_NAMES)).size).toBe(QUEST_TYPE_NAMES.length);
  });

  it("read a kind from an address, and nothing else", () => {
    expect(kindNamed("quiz")).toBe("quiz");
    expect(kindNamed("1")).toBeUndefined();
    expect(kindNamed(null)).toBeUndefined();
  });
});
