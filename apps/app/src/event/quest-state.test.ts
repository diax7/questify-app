import { describe, expect, it } from "vitest";
import { isStageDone, stateText } from "#src/event/quest-state.ts";
import type { Quest } from "#src/event/quests-api.ts";
import type { CommunityLock } from "#src/event/unlock.ts";
import { aQuest } from "#src/testing/quests.ts";

const t = (key: string, params?: Readonly<Record<string, string | number>>) =>
  params === undefined ? key : `${key} ${JSON.stringify(params)}`;

const lineOf = (fields: Partial<Quest>) =>
  stateText(aQuest("quest-1", fields), t, "en", "Asia/Riyadh");

const lock = (patch: Partial<CommunityLock> = {}): CommunityLock => ({
  goalId: "goal-1",
  title: { ar: null, en: "Goal" },
  measure: "points",
  threshold: 1500,
  state: "waiting",
  startsAt: "2026-11-09T10:00:00Z",
  ...patch,
});

describe("stateText", () => {
  it("says nothing for an open quest and one about to open", () => {
    expect(lineOf({ state: "open" })).toBeNull();
    expect(lineOf({ state: "not_yet" })).toBeNull();
  });

  it("names why a quest cannot be played", () => {
    expect(lineOf({ state: "done" })).toBe("questsTab.done");
    expect(lineOf({ state: "not_live" })).toBe("questsTab.notLive");
    expect(lineOf({ state: "paused" })).toBe("questsTab.paused");
    expect(lineOf({ state: "closed" })).toBe("questsTab.closed");
    expect(lineOf({ state: "locked" })).toBe("questsTab.locked");
    expect(lineOf({ state: "locked", lock: "order_locked" })).toBe("questsTab.notOpen.orderLocked");
  });

  it("calls a type or a state this build does not know unknown", () => {
    expect(lineOf({ type: "hologram" })).toBe("questsTab.unknown");
    expect(lineOf({ state: "hovering" as Quest["state"] })).toBe("questsTab.unknown");
  });

  it("names the numbers of a community lock instead of the plain locked line", () => {
    expect(lineOf({ state: "locked", lock: "community_locked", communityLock: lock() })).toBe(
      'community.unlock.points {"threshold":"1,500"}',
    );
  });

  it("says when a scheduled community lock starts, in the event's zone", () => {
    expect(lineOf({ state: "locked", communityLock: lock({ state: "scheduled" }) })).toMatch(
      /^community\.unlock\.starts \{"time":".+"\}$/,
    );
  });

  it("says a missed community goal is over", () => {
    expect(lineOf({ state: "locked", communityLock: lock({ state: "missed" }) })).toBe(
      "community.unlock.missed {}",
    );
  });

  it("ignores a community lock note on a quest that is not locked", () => {
    expect(lineOf({ state: "closed", communityLock: lock() })).toBe("questsTab.closed");
  });
});

describe("a finished stage", () => {
  const done = aQuest("gate", { state: "done", done: 1 });
  const isDone = (...others: readonly Quest[]) => isStageDone({ quests: [done, ...others] });

  it("has every quest done, by the server's rule: once is enough for one that can be done again", () => {
    expect(isDone()).toBe(true);
    expect(isDone(aQuest("lamp"))).toBe(false);
    expect(isDone(aQuest("lamp", { repeatCap: 3, done: 1 }))).toBe(true);
  });

  it("does not wait for a flash quest, a live poll or a goal that was missed", () => {
    expect(isDone(aQuest("quick", { flash: { closesAt: "2030-01-01T00:00:00Z" } }))).toBe(true);
    expect(isDone(aQuest("sky", { type: "vote", livePoll: true, state: "closed" }))).toBe(true);
    expect(isDone(aQuest("vote", { type: "vote", state: "closed" }))).toBe(false);
    expect(isDone(aQuest("gold", { communityLock: lock({ state: "missed" }) }))).toBe(true);
  });

  it("is not one that has only such quests", () => {
    expect(isStageDone({ quests: [aQuest("sky", { livePoll: true, done: 1 })] })).toBe(false);
    const skipped = aQuest("rained-off", { skipped: true });
    expect(isStageDone({ quests: [aQuest("gate", { done: 1 }), skipped] })).toBe(true);
    expect(isStageDone({ quests: [skipped] })).toBe(false);
  });
});
