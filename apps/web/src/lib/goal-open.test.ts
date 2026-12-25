import { describe, expect, it } from "vitest";
import type { Goal } from "#src/lib/community.ts";
import { asksForGoal, goalToOpen, namedGoal, type GoalAddress } from "#src/lib/goal-open.ts";

const goal = { id: "g1" } as Goal;
const address =
  (values: Partial<Record<GoalAddress, string>>) =>
  (name: GoalAddress): string | null =>
    values[name] ?? null;

describe("what the address of the page of goals opens", () => {
  it("is nothing while it asks for nothing", () => {
    const read = address({});
    expect(asksForGoal(read)).toBe(false);
    expect(namedGoal(read)).toBeNull();
    expect(goalToOpen(read, null)).toBeNull();
  });

  it("is a new goal, or a copy of the one it names", () => {
    expect(goalToOpen(address({ new: "1" }), null)).toEqual({ goal: null, like: null });
    const copy = address({ new: "1", like: "g1" });
    expect(asksForGoal(copy)).toBe(true);
    expect(namedGoal(copy)).toBe("g1");
    expect(goalToOpen(copy, goal)).toEqual({ goal: null, like: goal });
  });

  it("is the goal it names", () => {
    const read = address({ edit: "g1" });
    expect(namedGoal(read)).toBe("g1");
    expect(goalToOpen(read, goal)).toEqual({ goal, like: null });
  });

  it("is nothing when the goal it names is gone, to change it or to copy it", () => {
    expect(goalToOpen(address({ edit: "gone" }), null)).toBeNull();
    expect(goalToOpen(address({ new: "1", like: "gone" }), null)).toBeNull();
  });

  it("is nothing for a goal to copy without a word about a new one", () => {
    const read = address({ like: "g1" });
    expect(asksForGoal(read)).toBe(true);
    expect(goalToOpen(read, goal)).toBeNull();
  });
});
