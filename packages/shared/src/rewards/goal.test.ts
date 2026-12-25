import { describe, expect, it } from "vitest";
import { GOAL_SHUTS, goalShutOf, goalShutSchema, type GoalShop } from "#src/rewards/goal";

describe("goalShutSchema", () => {
  it("reads every reason there is, and none", () => {
    for (const shut of [...GOAL_SHUTS, null]) {
      expect(goalShutSchema.parse({ shut, opensAt: null })).toEqual({ shut, opensAt: null });
    }
  });

  it("reads the goal of an API from before, and one with a reason this version does not know", () => {
    expect(goalShutSchema.parse({ rewardId: "r" })).toEqual({});
    expect(goalShutSchema.parse({ shut: "moved", opensAt: null }).shut).toBe("moved");
  });

  it("refuses a time that is none", () => {
    expect(goalShutSchema.safeParse({ shut: "not_yet", opensAt: "soon" }).success).toBe(false);
  });
});

describe("goalShutOf", () => {
  const NOW = new Date("2026-11-01T12:00:00Z");
  const LATER = new Date("2026-11-01T12:00:01Z");
  const said = (
    shop: Partial<GoalShop>,
    prize: Partial<Readonly<{ kind: string; opensAt: Date | null }>> = {},
  ) =>
    goalShutOf(
      { kind: "item", opensAt: null, ...prize },
      { state: "open", deskFinished: false, reservation: true, ...shop },
      NOW,
    );

  it("says nothing of a prize that can be reserved now", () => {
    expect(said({})).toBeNull();
    expect(said({}, { opensAt: NOW })).toBeNull();
  });

  it("names the first reason a reservation is refused for", () => {
    const all = { deskFinished: true, reservation: false };
    expect(said({ ...all, state: "not_open" }, { opensAt: LATER })).toBe("shop_closed");
    expect(said({ ...all, state: "closed" })).toBe("shop_closed");
    expect(said(all, { opensAt: LATER })).toBe("desk_finished");
    expect(said({ reservation: false }, { opensAt: LATER })).toBe("at_desk");
    expect(said({}, { opensAt: LATER })).toBe("not_yet");
  });

  it("needs no desk for a digital prize", () => {
    const desk = { deskFinished: true, reservation: false };
    expect(said(desk, { kind: "digital" })).toBeNull();
    expect(said(desk, { kind: "digital", opensAt: LATER })).toBe("not_yet");
    expect(said(desk, { kind: "experience" })).toBe("desk_finished");
  });
});
