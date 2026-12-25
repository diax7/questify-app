import { describe, expect, it } from "vitest";
import {
  blankGift,
  checkBody,
  giftOf,
  giveProblems,
  readReached,
  readSessions,
  type GiveDraft,
} from "#src/lib/give.ts";

const RAKAN = { enrollmentId: "e1", username: "rakan" };
const DRAFT: GiveDraft = { ...blankGift(RAKAN), points: "50", reason: " Helped at the gate " };

describe("giving points by hand", () => {
  it("names what is missing from the top of the form down", () => {
    expect(giveProblems(blankGift(null))).toEqual(["person", "points", "reason"]);
    expect(giveProblems(DRAFT)).toEqual([]);
    expect(giveProblems({ ...DRAFT, points: "0" })).toEqual(["points"]);
    expect(giveProblems({ ...DRAFT, points: "2.5" })).toEqual(["points"]);
    expect(giveProblems({ ...DRAFT, points: "100001" })).toEqual(["points"]);
    expect(giveProblems({ ...DRAFT, what: "quest", points: "" })).toEqual(["quest"]);
    expect(giveProblems({ ...DRAFT, to: "list" })).toEqual(["lines"]);
    expect(giveProblems({ ...DRAFT, to: "quest" })).toEqual(["finished"]);
    expect(giveProblems({ ...DRAFT, to: "session" })).toEqual(["session"]);
  });

  it("asks for points whenever more than one person gets them", () => {
    const quest: GiveDraft = { ...DRAFT, what: "quest", quest: "q1", points: "" };
    expect(giveProblems(quest)).toEqual([]);
    expect(giveProblems({ ...quest, to: "list", lines: "rakan" })).toEqual(["points"]);
  });

  it("goes to one person through their own door, as points or as a quest", () => {
    expect(giftOf(DRAFT, null)).toEqual({
      path: "/players/e1/awards",
      payload: { points: 50, reason: "Helped at the gate" },
    });
    expect(giftOf({ ...DRAFT, what: "quest", quest: "q1" }, null)).toEqual({
      path: "/players/e1/awards",
      payload: { questId: "q1", reason: "Helped at the gate" },
    });
  });

  it("goes to many exactly as the check found them", () => {
    const reached = readReached({ count: 1, matched: [RAKAN], notFound: ["x"], inactive: [] });
    const list: GiveDraft = { ...DRAFT, to: "list", lines: "rakan\nx" };
    expect(checkBody(list)).toEqual({ lines: "rakan\nx" });
    expect(giftOf(list, reached ?? null)).toEqual({
      path: "/bulk-awards",
      payload: { enrollmentIds: ["e1"], points: 50, reason: "Helped at the gate" },
    });
    const quest: GiveDraft = { ...DRAFT, to: "quest", finished: "q1" };
    expect(checkBody(quest)).toEqual({ questId: "q1" });
    expect(giftOf(quest, null).payload).toEqual({
      questId: "q1",
      points: 50,
      reason: "Helped at the gate",
    });
    const session: GiveDraft = { ...DRAFT, to: "session", session: "s1" };
    expect(checkBody(session)).toEqual({ sessionId: "s1" });
    expect(giftOf(session, null).payload).toMatchObject({ sessionId: "s1" });
  });

  it("reads the check, the sessions and the limits, and refuses other shapes", () => {
    expect(readReached({ count: 12 })).toEqual({
      count: 12,
      earlier: 0,
      matched: [],
      inactive: [],
      notFound: [],
    });
    expect(readReached({ count: 2, earlier: 1 })?.earlier).toBe(1);
    expect(readReached({})).toBeUndefined();
    expect(readSessions({ sessions: [{ id: "s1", titleAr: "جولة", titleEn: null }] })).toEqual([
      { id: "s1", title: { ar: "جولة", en: null } },
    ]);
    expect(readSessions([])).toBeUndefined();
  });
});
