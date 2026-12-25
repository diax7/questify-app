import { describe, expect, it } from "vitest";
import { goalStands, goalState } from "#src/event/goal.ts";
import type { Goal } from "#src/event/home-api.ts";

const goal: Goal = {
  rewardId: "r",
  name: { ar: "قهوة", en: "Coffee" },
  image: null,
  price: 90,
  left: 30,
  pinned: true,
  soldOut: false,
  communityLock: null,
};
const locked: Goal = {
  ...goal,
  left: 0,
  communityLock: { title: { ar: "هدف", en: "Goal" }, threshold: 100, endsAt: null } as never,
};

describe("the reward a player saves for", () => {
  it("is ahead, ready once the points are there, held back by a goal of everyone, or gone", () => {
    expect(goalState(goal)).toBe("ahead");
    expect(goalState({ ...goal, left: 0 })).toBe("ready");
    expect(goalState({ ...goal, left: -5 })).toBe("ready");
    expect(goalState(locked)).toBe("locked");
    expect(goalState({ ...locked, soldOut: true })).toBe("gone");
  });

  it("stands after the event only while it can still be reserved", () => {
    expect(goalStands(goal, false)).toBe(true);
    expect(goalStands(goal, true)).toBe(false);
    expect(goalStands({ ...goal, left: 0 }, true)).toBe(true);
    expect(goalStands({ ...goal, left: 0, soldOut: true }, true)).toBe(false);
    expect(goalStands(locked, true)).toBe(false);
  });
});
