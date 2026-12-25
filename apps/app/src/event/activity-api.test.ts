import { describe, expect, it } from "vitest";
import { activityAnswer, readActivity } from "#src/event/activity-api.ts";
import { answered, refused } from "#src/testing/answers.ts";

const ENTRY = {
  id: "41",
  at: "2026-11-01T12:00:00.000Z",
  kind: "quest",
  scoreDelta: 10,
  balanceDelta: 10,
  reason: { type: "quest", questId: "q1", title: { ar: null, en: "Find the word" } },
};

describe("readActivity and activityAnswer", () => {
  it("reads entries and the cursor", () => {
    expect(readActivity({ entries: [ENTRY], nextCursor: "41" })).toEqual({
      entries: [
        {
          ...ENTRY,
          reason: undefined,
          questId: "q1",
          title: { ar: null, en: "Find the word" },
          multiplier: null,
          bonusSlots: null,
          streakDays: null,
        },
      ].map(({ reason: _reason, ...entry }) => entry),
      nextCursor: "41",
    });
  });

  it("reads a streak bonus line's day, and null for any other line or an older API (T-405b)", () => {
    const line = { ...ENTRY, kind: "streak", streakDays: 4 };
    expect(readActivity({ entries: [line], nextCursor: null })?.entries[0]).toMatchObject({
      kind: "streak",
      streakDays: 4,
    });
    expect(readActivity({ entries: [ENTRY], nextCursor: null })?.entries[0]?.streakDays).toBeNull();
  });

  it("shows a kind or reason this app does not know, without a title", () => {
    const spend = {
      ...ENTRY,
      kind: "spend",
      scoreDelta: 0,
      balanceDelta: -50,
      reason: { type: "reward" },
    };
    expect(readActivity({ entries: [spend], nextCursor: null })?.entries[0]).toMatchObject({
      kind: "spend",
      balanceDelta: -50,
      title: null,
    });
  });

  it("treats any other shape as a failure to load", () => {
    expect(
      readActivity({ entries: [{ ...ENTRY, scoreDelta: "10" }], nextCursor: null }),
    ).toBeUndefined();
    expect(
      readActivity({ entries: [{ ...ENTRY, reason: null }], nextCursor: null }),
    ).toBeUndefined();
    expect(readActivity({ entries: [], nextCursor: 41 })).toBeUndefined();
    expect(readActivity({ nextCursor: null })).toBeUndefined();
  });

  it("waits when pending and forgets only on the server's definite answer", () => {
    expect(activityAnswer(answered({ entries: [], nextCursor: null }))).toEqual({
      kind: "page",
      page: { entries: [], nextCursor: null },
    });
    expect(activityAnswer(refused(403, "membership_pending"))).toEqual({ kind: "pending" });
    expect(activityAnswer(refused(403, "not_enrolled"))).toEqual({ kind: "gone" });
    expect(activityAnswer(refused(500, "internal"))).toEqual({ kind: "network" });
    expect(activityAnswer({ kind: "network" })).toEqual({ kind: "network" });
  });
});
