import { describe, expect, it } from "vitest";
import { categoryNotes, type Category } from "#src/event/quests-api.ts";
import { aQuest, aStage } from "#src/testing/quests.ts";

const SHUT = [
  aQuest("a", { state: "locked", lock: "category_not_started" }),
  aQuest("b", { state: "locked", lock: "category_locked" }),
];

describe("categoryNotes, all together", () => {
  it("says everything in its order: community, opens, unlock, resets, item", () => {
    const lock = {
      goalId: "g",
      title: { ar: null, en: "Goal" },
      measure: "points" as const,
      threshold: 100,
      state: "waiting" as const,
      startsAt: "2030-01-01T00:00:00.000Z",
    };
    const all: Category = {
      ...aStage("c", SHUT),
      communityLock: lock,
      opensAt: "2030-01-01T10:00:00.000Z",
      unlockAfter: { id: "z", name: { ar: null, en: "Zed" } },
      refresh: "daily",
      resetsAt: "2030-01-02T01:00:00.000Z",
      bonus: { points: 50, earned: 20, settled: false, item: { ar: null, en: "Cap" } },
    };
    expect(categoryNotes(all)).toEqual([
      { kind: "community", note: lock },
      { kind: "opens", at: "2030-01-01T10:00:00.000Z" },
      { kind: "unlockAfter", name: { ar: null, en: "Zed" } },
      { kind: "resets", refresh: "daily", at: "2030-01-02T01:00:00.000Z" },
      { kind: "bonusItem", name: { ar: null, en: "Cap" } },
    ]);
  });

  it("leaves out an opening or unlock note whose date is missing or whose quests are open", () => {
    expect(categoryNotes({ ...aStage("c", SHUT), opensAt: null, unlockAfter: null })).toEqual([]);
    const open: Category = {
      ...aStage("c", [aQuest("a")]),
      opensAt: "2030-01-01T10:00:00.000Z",
      unlockAfter: { id: "z", name: { ar: null, en: "Zed" } },
    };
    expect(categoryNotes(open)).toEqual([]);
  });

  it("promises an item only while the bonus is not settled", () => {
    const item = { ar: null, en: "Cap" };
    const stage = (settled: boolean) =>
      aStage("c", [aQuest("a")], { bonus: { points: 0, earned: 0, settled, item } });
    expect(categoryNotes(stage(false))).toEqual([{ kind: "bonusItem", name: item }]);
    expect(categoryNotes(stage(true))).toEqual([]);
  });
});
