import { describe, expect, it } from "vitest";
import {
  BLANK_STAGE,
  hasRules,
  refusedStage,
  stageBody,
  stageChanges,
  stageProblems,
  stageTypedOf,
  type StageTyped,
} from "#src/lib/quest-stage.ts";
import type { CategoryView } from "#src/lib/quests.ts";

const STAGE: CategoryView = {
  id: "c1",
  name: { ar: "الأولى", en: null },
  position: 0,
  orderMode: "in_order",
  opensAt: "2030-11-01T13:00:00.000Z",
  unlockAfter: "c0",
  completionBonus: 250,
  refresh: "weekly",
  hidden: true,
  itemId: "i1",
  quests: [],
};
const TYPED: StageTyped = {
  nameAr: "الأولى",
  nameEn: "",
  orderMode: "in_order",
  opensAt: "2030-11-01T16:00",
  unlockAfter: "c0",
  completionBonus: 250,
  itemId: "i1",
  refresh: "weekly",
  hidden: true,
};

const refused = (field: unknown) => ({ code: "invalid_category", details: { field } });

describe("a stage in its form", () => {
  it("shows its opening in the event's zone, and what is not set as empty", () => {
    expect(stageTypedOf(STAGE, "Asia/Riyadh")).toEqual(TYPED);
    expect(
      stageTypedOf({ ...STAGE, opensAt: null, unlockAfter: null, itemId: null }, "Asia/Riyadh"),
    ).toMatchObject({ opensAt: "", unlockAfter: "", itemId: "" });
  });

  it("goes to the API whole, with nothing for what is empty", () => {
    expect(stageBody(TYPED)).toEqual({
      name: { ar: "الأولى", en: "" },
      orderMode: "in_order",
      opensAt: "2030-11-01T16:00",
      unlockAfter: "c0",
      completionBonus: 250,
      itemId: "i1",
      refresh: "weekly",
      hidden: true,
    });
    expect(stageBody({ ...BLANK_STAGE, completionBonus: Number.NaN })).toEqual({
      name: { ar: "", en: "" },
      orderMode: "any",
      opensAt: null,
      unlockAfter: null,
      completionBonus: 0,
      itemId: null,
      refresh: "none",
      hidden: false,
    });
  });

  it("sends only what somebody changed", () => {
    expect(stageChanges(TYPED, TYPED)).toEqual({});
    expect(stageChanges({ ...TYPED, nameEn: "One" }, TYPED)).toEqual({
      name: { ar: "الأولى", en: "One" },
    });
    expect(stageChanges({ ...TYPED, unlockAfter: "", hidden: false }, TYPED)).toEqual({
      unlockAfter: null,
      hidden: false,
    });
  });

  it("has rules as soon as one differs from a new stage, whatever its name", () => {
    expect(hasRules({ ...BLANK_STAGE, nameEn: "One" })).toBe(false);
    expect(hasRules({ ...BLANK_STAGE, completionBonus: Number.NaN })).toBe(false);
    expect(hasRules({ ...BLANK_STAGE, completionBonus: 5 })).toBe(true);
    expect(hasRules({ ...BLANK_STAGE, hidden: true })).toBe(true);
  });
});

describe("what is wrong with a stage", () => {
  it("wants a name in one of the languages", () => {
    expect(stageProblems(BLANK_STAGE)).toEqual(["name"]);
    expect(stageProblems({ ...BLANK_STAGE, nameEn: "  " })).toEqual(["name"]);
    expect(stageProblems({ ...BLANK_STAGE, nameAr: "أ" })).toEqual([]);
  });

  it.each([
    [Number.NaN, []],
    [0, []],
    [100_000, []],
    [100_001, ["completionBonus"]],
    [-1, ["completionBonus"]],
    [2.5, ["completionBonus"]],
    [Number.NEGATIVE_INFINITY, ["completionBonus"]],
  ])("a bonus of %s: %j", (completionBonus, expected) => {
    expect(stageProblems({ ...TYPED, completionBonus })).toEqual(expected);
  });

  it("puts the API's refusal at its field", () => {
    expect(refusedStage(refused("unlockAfter"))).toBe("unlockAfter");
    expect(refusedStage(refused("toString"))).toBeUndefined();
    expect(refusedStage({ code: "invalid_category" })).toBeUndefined();
    expect(refusedStage({ code: "limit_reached", details: { field: "name" } })).toBeUndefined();
    expect(refusedStage(null)).toBeUndefined();
  });
});
