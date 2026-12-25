import { describe, expect, it } from "vitest";
import { goalBody } from "./goal";
import { sampleOf, type PreviewStanding } from "./sample";
import type { PreviewGoal } from "./team";

const NOW = new Date("2026-12-24T09:00:00.000Z");
const both = (text: string) => ({ ar: `${text} ع`, en: text });

const GOAL: PreviewGoal = {
  id: "goal",
  title: both("Light the oasis"),
  measure: "completions",
  target: 200,
  startsAt: "2026-12-26T09:00:00.000Z",
  endsAt: "2026-12-26T11:00:00.000Z",
  paidTo: "everyone",
  steps: [
    { threshold: 50, isGoal: false, reward: { kind: "moment", moment: both("The band plays") } },
    {
      threshold: 120,
      isGoal: false,
      reward: { kind: "unlock", target: { kind: "quest", id: "quest", name: both("The well") } },
    },
    { threshold: 200, isGoal: true, reward: { kind: "points", points: 25 } },
  ],
};

/** The event runs now, so the phone stands inside it at every standing but the first and the last. */
const EVENT = { startsAt: "2026-12-24T08:00:00.000Z", endsAt: "2026-12-27T08:00:00.000Z" };
const shown = (standing: PreviewStanding, change: Partial<PreviewGoal> = {}) =>
  goalBody({ ...GOAL, ...change }, sampleOf(EVENT, standing, NOW));
const reached = (standing: PreviewStanding) =>
  shown(standing)?.steps.map(({ reachedAt }) => reachedAt !== null);

describe("the community goal on the phone", () => {
  it("begins empty and is as far as the player who is looked at", () => {
    expect(shown("first")).toMatchObject({ progress: 0, status: "running", contributed: false });
    expect(shown("halfway")).toMatchObject({ progress: 100, status: "running", contributed: true });
    expect(shown("done")).toMatchObject({ progress: 200, status: "reached" });
    expect(reached("first")).toEqual([false, false, false]);
    expect(reached("halfway")).toEqual([true, false, false]);
    expect(reached("done")).toEqual([true, true, true]);
  });

  it("is there only while the event runs, and only when there is one", () => {
    expect(shown("before")).toBeNull();
    expect(shown("after")).toBeNull();
    expect(goalBody(undefined, sampleOf(EVENT, "first", NOW))).toBeNull();
  });

  it("runs from now on for as long as it will, and to its own end once it has begun", () => {
    expect(shown("first")?.endsAt).toBe("2026-12-24T11:00:00.000Z");
    const begun = { startsAt: "2026-12-24T08:30:00.000Z", endsAt: "2026-12-24T09:15:00.000Z" };
    expect(shown("first", begun)?.endsAt).toBe(begun.endsAt);
  });

  it("runs in the hours of an event that is still ahead, not in today's", () => {
    const ahead = { startsAt: "2027-01-10T14:00:00.000Z", endsAt: "2027-01-10T20:00:00.000Z" };
    const first = goalBody({ ...GOAL, ...ahead }, sampleOf(ahead, "first", NOW));
    expect(first?.endsAt).toBe(ahead.endsAt);
    const half = goalBody({ ...GOAL, ...ahead }, sampleOf(ahead, "halfway", NOW));
    expect(half?.steps[0]?.reachedAt).toBe("2027-01-10T17:00:00.000Z");
  });

  it("has no time left while its end is typed before its start", () => {
    expect(shown("first", { endsAt: "2026-12-26T08:00:00.000Z" })?.endsAt).toBe(NOW.toISOString());
  });

  it("says what every step gives, by its kind", () => {
    expect(shown("first")?.steps.map(({ reward }) => reward)).toEqual([
      { kind: "moment", moment: both("The band plays") },
      { kind: "unlock", target: { kind: "quest", id: "quest", name: both("The well") } },
      { kind: "points", points: 25 },
    ]);
    expect(shown("first")).toMatchObject({ title: both("Light the oasis"), paidTo: "everyone" });
  });

  it("holds nothing of the team's that has no name here", () => {
    const [step] = GOAL.steps;
    const strange = { ...GOAL, note: "SECRET", steps: [{ ...step, note: "SECRET" }] };
    const answer = goalBody(strange as PreviewGoal, sampleOf(EVENT, "halfway", NOW));
    expect(JSON.stringify(answer)).not.toContain("SECRET");
  });
});
