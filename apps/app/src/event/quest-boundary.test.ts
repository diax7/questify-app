import { describe, expect, it } from "vitest";
import { nextQuestBoundary } from "#src/event/quest-boundary.ts";
import type { Category } from "#src/event/quests-api.ts";
import { aList, aQuest, aStage } from "#src/testing/quests.ts";

const NOW = Date.parse("2026-12-24T12:00:00Z");
const at = (minutes: number): string => new Date(NOW + minutes * 60_000).toISOString();
/** How many minutes until the clock changes such a stage. */
const until = (...stages: readonly Category[]): number | null => {
  const left = nextQuestBoundary(aList(...stages), NOW);
  return left === null ? null : left / 60_000;
};

describe("when the clock changes a list of quests", () => {
  it("is when the next one opens or ends, or its points are no longer doubled", () => {
    const later = aQuest("later", { state: "not_yet", opensAt: at(30), closesAt: at(90) });
    const open = aQuest("open", { opensAt: at(-60), closesAt: at(45) });
    expect(until(aStage("a", [later, open]))).toBe(30);
    expect(until(aStage("a", [open]))).toBe(45);
    const flash = aQuest("flash", { flash: { closesAt: at(8) } });
    const doubled = aQuest("doubled", { boost: { multiplier: 2, endsAt: at(5) } });
    expect(until(aStage("a", [open, flash]), aStage("b", [doubled]))).toBe(5);
  });

  it("is when a stage opens that waits for its time, or starts again", () => {
    const shut = aQuest("shut", { state: "locked", lock: "category_not_started" });
    expect(until(aStage("a", [shut], { opensAt: at(20) }))).toBe(20);
    expect(until(aStage("a", [aQuest("a")], { opensAt: at(-20) }))).toBeNull();
    const daily = aStage("a", [aQuest("a", { state: "done", done: 1 })], {
      refresh: "daily",
      resetsAt: at(600),
    });
    expect(until(daily)).toBe(600);
  });

  it("is when the event itself begins or ends", () => {
    const list = aList(aStage("a", [aQuest("open", { closesAt: at(45) })]));
    const during = (statusNow: string) => {
      const event = { ...list.event, statusNow, startsAt: at(10), endsAt: at(20) };
      return (nextQuestBoundary({ ...list, event }, NOW) ?? 0) / 60_000;
    };
    expect(["scheduled", "live", "ended", "draft"].map(during)).toEqual([10, 20, 45, 45]);
  });

  it("has passed when the list was read before it", () => {
    const later = aQuest("later", { state: "not_yet", opensAt: at(-2) });
    expect(until(aStage("a", [later]))).toBe(-2);
  });

  it("does not come for what is over, or never ends", () => {
    const over = aQuest("over", { state: "closed", opensAt: at(-60), closesAt: at(-10) });
    const done = aQuest("done", { state: "done", done: 1, closesAt: at(10) });
    expect(until(aStage("a", [over, done, aQuest("open")]))).toBeNull();
    expect(until()).toBeNull();
    const unreadable = aQuest("unreadable", { closesAt: "soon" });
    expect(until(aStage("a", [unreadable]))).toBeNull();
  });
});
