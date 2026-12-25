import type { Achievement } from "@questify/shared";
import { describe, expect, it } from "vitest";
import {
  goalOf,
  isNewMedal,
  medalsBefore,
  medalsOf,
  stepsOf,
} from "#src/questify/achievement-steps.ts";

const TIERS: Achievement["tiers"] = [
  { tier: "bronze", target: 10 },
  { tier: "silver", target: 50 },
  { tier: "gold", target: 200 },
];
type Part = Parameters<typeof stepsOf>[0];
const way = (progress: number, tier: Part["tier"], next: Part["next"]): Part => ({
  tiers: TIERS,
  progress,
  tier,
  next,
});
const filled = (part: Part) => stepsOf(part).map((step) => step.filled);

describe("the way through the three medals", () => {
  it("fills each stretch from the medal before it", () => {
    expect(filled(way(0, null, { tier: "bronze", target: 10 }))).toEqual([0, 0, 0]);
    expect(filled(way(4, null, { tier: "bronze", target: 10 }))).toEqual([0.4, 0, 0]);
    expect(filled(way(30, "bronze", { tier: "silver", target: 50 }))).toEqual([1, 0.5, 0]);
    expect(filled(way(203, "gold", null))).toEqual([1, 1, 1]);
  });

  it("keeps a medal the server gave, also when the count has fallen since", () => {
    const steps = stepsOf(way(42, "silver", { tier: "gold", target: 200 }));
    expect(steps.map(({ reached }) => reached)).toEqual([true, true, false]);
    expect(steps.map((step) => step.filled)).toEqual([1, 1, 0]);
  });

  it("knows only the next medal of an older server, and none once all are won", () => {
    const older = { progress: 3, tier: "bronze", next: { tier: "silver", target: 4 } } as const;
    expect(stepsOf(older)).toEqual([{ tier: "silver", target: 4, reached: false, filled: 0.75 }]);
    expect(stepsOf({ progress: 9, tier: "gold", next: null })).toEqual([]);
  });
});

describe("what the number counts to", () => {
  it("is the next medal, and the last one after it was won", () => {
    expect(goalOf(way(30, "bronze", { tier: "silver", target: 50 }))).toBe(50);
    expect(goalOf(way(203, "gold", null))).toBe(200);
    expect(goalOf({ progress: 0, next: null })).toBe(1);
    expect(goalOf({ progress: 9, next: null })).toBe(9);
  });
});

describe("the medals a player has seen", () => {
  const held = [
    { id: "quests", tier: "silver" },
    { id: "friends", tier: "bronze" },
    { id: "places", tier: null },
  ] as const;

  it("are those they hold, and a higher one is new", () => {
    expect(medalsOf(held)).toEqual({ quests: "silver", friends: "bronze" });
    expect(isNewMedal({ id: "quests", tier: "silver" }, { quests: "bronze" })).toBe(true);
    expect(isNewMedal({ id: "quests", tier: "bronze" }, {})).toBe(true);
    expect(isNewMedal({ id: "quests", tier: "silver" }, { quests: "silver" })).toBe(false);
    expect(isNewMedal({ id: "quests", tier: "bronze" }, { quests: "gold" })).toBe(false);
    expect(isNewMedal({ id: "quests", tier: null }, {})).toBe(false);
  });

  it("before a sync are the ones below the lowest it wrote", () => {
    const written = [
      { id: "quests", tier: "silver", xp: 20 },
      { id: "quests", tier: "bronze", xp: 10 },
    ] as const;
    expect(medalsBefore(held, [...written])).toEqual({ friends: "bronze" });
    expect(medalsBefore(held, [written[0]])).toEqual({ quests: "bronze", friends: "bronze" });
    expect(medalsBefore(held, [])).toEqual(medalsOf(held));
  });
});
