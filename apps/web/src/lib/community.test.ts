import { describe, expect, it } from "vitest";
import {
  goalsInOrder,
  goalsOf,
  isLive,
  issuesOf,
  settleAnswerOf,
  type Goal,
} from "#src/lib/community.ts";

const goal = (id: string, status: Goal["status"], more: Partial<Goal> = {}): Goal =>
  ({
    id,
    status,
    finalAt: null,
    startsAt: "2030-01-01T07:00:00.000Z",
    endsAt: "2030-01-01T08:00:00.000Z",
    ...more,
  }) as Goal;

describe("what the API answers about community goals (T-306b)", () => {
  it("is the goals, or nothing this page knows", () => {
    const running = goal("g1", "running");
    expect(goalsOf({ goals: [running] })).toEqual([running]);
    expect(goalsOf({})).toBeUndefined();
    expect(goalsOf(null)).toBeUndefined();
  });

  it("names the fields a refusal is about", () => {
    expect(issuesOf({ details: { issues: ["target", 3] } })).toEqual(["target"]);
    expect(issuesOf({ details: {} })).toEqual([]);
    expect(issuesOf({})).toEqual([]);
  });

  it("says how far the paying is", () => {
    const paying = { status: "paying", goals: 0, due: 3 };
    expect(settleAnswerOf(paying)).toEqual(paying);
    expect(settleAnswerOf({ status: "done" })).toBeUndefined();
  });
});

describe("a goal that moves", () => {
  it("runs, or is reached and still counts its last points", () => {
    expect(isLive({ status: "running", finalAt: null })).toBe(true);
    expect(isLive({ status: "reached", finalAt: null })).toBe(true);
    expect(isLive({ status: "reached", finalAt: "2030-01-01T08:01:00.000Z" })).toBe(false);
    expect(isLive({ status: "scheduled", finalAt: null })).toBe(false);
    expect(isLive({ status: "missed", finalAt: null })).toBe(false);
  });
});

describe("the order of the goals", () => {
  it("has what runs first, then what comes next, then what is over from the latest back", () => {
    const over = { finalAt: "2030-01-01T09:00:00.000Z" };
    const mixed = [
      goal("early", "missed", { ...over, endsAt: "2030-01-01T03:00:00.000Z" }),
      goal("later", "scheduled", { startsAt: "2030-01-01T12:00:00.000Z" }),
      goal("late", "reached", { ...over, endsAt: "2030-01-01T05:00:00.000Z" }),
      goal("next", "scheduled", { startsAt: "2030-01-01T10:00:00.000Z" }),
      goal("now", "running"),
    ];
    expect(goalsInOrder(mixed).map(({ id }) => id)).toEqual([
      "now",
      "next",
      "later",
      "late",
      "early",
    ]);
  });
});
