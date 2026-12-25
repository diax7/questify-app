import { QUESTIFY_METRICS } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { TAB_ART } from "#src/art/meaning.ts";
import { kindOf, missing, nearest, openFirst } from "#src/questify/quest-kind.ts";

const quest = (id: string, done: boolean) => ({ id, done });

describe("what a Questify quest counts (PG-30)", () => {
  it("has a picture of its own for every kind, the one the console shows, and a way to do it", () => {
    expect(QUESTIFY_METRICS.map((metric) => [metric, kindOf(metric).art])).toEqual([
      ["events", TAB_ART.event],
      ["cities", TAB_ART.map],
      ["quests", TAB_ART.quests],
      ["interests_set", TAB_ART.explore],
    ]);
    expect(QUESTIFY_METRICS.every((metric) => kindOf(metric).to !== null)).toBe(true);
  });

  it("still shows a kind that was added after the app was built (ADR-320)", () => {
    expect(kindOf("friends_met")).toEqual({ art: TAB_ART.quests, to: null });
    expect(kindOf("toString")).toEqual({ art: TAB_ART.quests, to: null });
  });

  it("puts what is still to be done first and keeps the console's order", () => {
    const listed = [quest("a", true), quest("b", false), quest("c", true), quest("d", false)];
    expect(openFirst(listed).map(({ id }) => id)).toEqual(["b", "d", "a", "c"]);
  });
});

const counted = (id: string, progress: number, target: number, done = false) => ({
  id,
  progress,
  target,
  done,
});

describe("the quest to do next", () => {
  it("is the open one with the most of it done", () => {
    const list = [counted("a", 1, 3), counted("b", 5, 6), counted("c", 10, 10, true)];
    expect(nearest(list)?.id).toBe("b");
    expect(nearest([counted("a", 2, 3), counted("b", 4, 6)])?.id).toBe("a");
  });

  it("is none before the first step, and none while only one is open", () => {
    expect(nearest([counted("a", 0, 3), counted("b", 0, 1)])).toBeNull();
    expect(nearest([counted("a", 2, 3), counted("b", 3, 3, true)])).toBeNull();
    expect(nearest([])).toBeNull();
  });

  it("knows what is still missing, never less than nothing", () => {
    expect(missing(counted("a", 2, 3))).toBe(1);
    expect(missing(counted("a", 5, 3))).toBe(0);
  });
});
