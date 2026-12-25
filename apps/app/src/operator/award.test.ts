import { describe, expect, it } from "vitest";
import {
  EMPTY_DRAFT,
  amountOf,
  awardBody,
  awardFormOf,
  canAward,
  capProblem,
  digitsOf,
  fitting,
  foundPlayerOf,
  pointsOf,
  reasonOk,
  refusalSaid,
  savedSince,
  type AwardDraft,
  type AwardForm,
  type FoundPlayer,
} from "#src/operator/award.ts";

const FORM: AwardForm = {
  capEach: 200,
  capDay: 500,
  leftToday: 450,
  live: true,
  quests: [{ id: "q1", title: { ar: "الكنز", en: "Treasure" }, points: 150, type: "quiz" }],
};
const SARA: FoundPlayer = {
  enrollmentId: "e1",
  username: "Sara_88",
  avatar: "fox",
  active: true,
  fullName: null,
};
const FILLED: AwardDraft = { mode: "points", questId: null, points: "50", reason: "Helped out" };

describe("awardFormOf", () => {
  it("reads the caps, what is left, and the well-formed quests", () => {
    expect(
      awardFormOf({
        capEach: 200,
        capDay: 500,
        leftToday: 450,
        live: true,
        quests: [
          { id: "q1", title: { ar: "الكنز", en: "Treasure" }, points: 150, type: "quiz" },
          { id: "q2", title: { en: "No points" } },
          { title: {}, points: 5 },
          "junk",
        ],
      }),
    ).toEqual(FORM);
  });

  it("reads a missing title as empty, no kind as none, and anything but true as not live", () => {
    expect(
      awardFormOf({
        capEach: 1,
        capDay: 1,
        leftToday: 0,
        live: "yes",
        quests: [{ id: "q", title: null, points: 0 }],
      }),
    ).toEqual({
      capEach: 1,
      capDay: 1,
      leftToday: 0,
      live: false,
      quests: [{ id: "q", title: { ar: null, en: null }, points: 0, type: null }],
    });
    expect(awardFormOf({ capEach: 1, capDay: 1, leftToday: 0 })?.quests).toEqual([]);
  });

  it("refuses a malformed form", () => {
    expect(awardFormOf(null)).toBeUndefined();
    expect(awardFormOf({ capDay: 1, leftToday: 1 })).toBeUndefined();
    expect(awardFormOf({ capEach: 1, leftToday: 1 })).toBeUndefined();
    expect(awardFormOf({ capEach: 1, capDay: 1 })).toBeUndefined();
    expect(awardFormOf({ capEach: -1, capDay: 1, leftToday: 1 })).toBeUndefined();
    expect(awardFormOf({ capEach: 1.5, capDay: 1, leftToday: 1 })).toBeUndefined();
  });
});

describe("foundPlayerOf", () => {
  it("reads the member, a miss, and a malformed answer", () => {
    expect(foundPlayerOf({ player: { ...SARA } })).toEqual(SARA);
    expect(foundPlayerOf({ player: { enrollmentId: "e1", username: "x" } })).toEqual({
      enrollmentId: "e1",
      username: "x",
      avatar: "",
      active: false,
      fullName: null,
    });
    const named = { ...SARA, fullName: "Sara Example" };
    expect(foundPlayerOf({ player: named })).toEqual(named);
    expect(foundPlayerOf({ player: null })).toBeNull();
    expect(foundPlayerOf({})).toBeUndefined();
    expect(foundPlayerOf("x")).toBeUndefined();
    expect(foundPlayerOf({ player: { username: "x" } })).toBeUndefined();
    expect(foundPlayerOf({ player: { enrollmentId: "e1" } })).toBeUndefined();
  });
});

describe("digitsOf", () => {
  it("keeps the digits of what is typed, whatever the phone's language", () => {
    expect(digitsOf("٥٠")).toBe("50");
    expect(digitsOf("۱۲٣4")).toBe("1234");
    expect(digitsOf("1,000 +")).toBe("1000");
    expect(digitsOf("abc")).toBe("");
  });
});

describe("pointsOf and reasonOk", () => {
  it("takes a whole number of up to six digits; one that is too large meets its limit in words", () => {
    expect(pointsOf(" 50 ")).toBe(50);
    expect(pointsOf("1")).toBe(1);
    expect(pointsOf("100000")).toBe(100000);
    expect(pointsOf("999999")).toBe(999999);
    expect(capProblem(999999, FORM)?.key).toBe("awards.overEach");
    expect(pointsOf("٥٠")).toBe(50);
    expect(pointsOf("0")).toBeUndefined();
    expect(pointsOf("1234567")).toBeUndefined();
    expect(pointsOf("5.5")).toBeUndefined();
    expect(pointsOf("-5")).toBeUndefined();
    expect(pointsOf("")).toBeUndefined();
  });

  it("wants a reason of 1 to 300 characters after trimming", () => {
    expect(reasonOk(" a ")).toBe(true);
    expect(reasonOk("   ")).toBe(false);
    expect(reasonOk("x".repeat(300))).toBe(true);
    expect(reasonOk("x".repeat(301))).toBe(false);
  });
});

describe("amountOf, capProblem and canAward", () => {
  it("takes the typed amount or the picked quest's points", () => {
    expect(amountOf(FILLED, FORM)).toBe(50);
    expect(amountOf({ ...FILLED, mode: "quest", questId: "q1" }, FORM)).toBe(150);
    expect(amountOf({ ...FILLED, mode: "quest", questId: null }, FORM)).toBeUndefined();
  });

  it("names the per-award cap first, then what is left today, each at its boundary", () => {
    expect(capProblem(200, FORM)).toBeUndefined();
    expect(capProblem(201, FORM)).toEqual({ key: "awards.overEach", params: { limit: "200" } });
    const low = { ...FORM, leftToday: 50 };
    expect(capProblem(50, low)).toBeUndefined();
    expect(capProblem(51, low)).toEqual({ key: "awards.overDay", params: { left: "50" } });
  });

  it("stays off until everything is filled, inside the caps, while live", () => {
    expect(canAward(SARA, FILLED, FORM)).toBe(true);
    expect(canAward(null, FILLED, FORM)).toBe(false);
    expect(canAward({ ...SARA, active: false }, FILLED, FORM)).toBe(false);
    expect(canAward(SARA, { ...FILLED, reason: " " }, FORM)).toBe(false);
    expect(canAward(SARA, { ...FILLED, points: "" }, FORM)).toBe(false);
    expect(canAward(SARA, { ...FILLED, points: "201" }, FORM)).toBe(false);
    expect(canAward(SARA, FILLED, { ...FORM, live: false })).toBe(false);
    expect(canAward(SARA, EMPTY_DRAFT, FORM)).toBe(false);
  });
});

describe("fitting", () => {
  it("gives points where there is no quest to give, and leaves the rest as it is", () => {
    const quest = { ...FILLED, mode: "quest", questId: "q1" } as const;
    expect(fitting(quest, FORM)).toBe(quest);
    expect(fitting(quest, { ...FORM, quests: [] })).toEqual({ ...quest, mode: "points" });
    expect(fitting(FILLED, { ...FORM, quests: [] })).toBe(FILLED);
  });
});

describe("savedSince", () => {
  it("counts what this operator gave between two readings, also when the limit was changed", () => {
    expect(savedSince(FORM, { ...FORM, leftToday: 400 })).toBe(50);
    expect(savedSince(FORM, FORM)).toBe(0);
    expect(savedSince(FORM, { ...FORM, capDay: 900, leftToday: 850 })).toBe(0);
    expect(savedSince(FORM, { ...FORM, capDay: 900, leftToday: 800 })).toBe(50);
    // A new day begins with nothing given.
    expect(savedSince({ ...FORM, leftToday: 100 }, { ...FORM, leftToday: 500 })).toBe(0);
  });
});

describe("awardBody", () => {
  it("sends exactly one of a quest or an amount, with the trimmed reason", () => {
    expect(awardBody("ev", SARA, { ...FILLED, reason: " Helped " })).toEqual({
      eventId: "ev",
      enrollmentId: "e1",
      points: 50,
      reason: "Helped",
    });
    expect(awardBody("ev", SARA, { ...FILLED, mode: "quest", questId: "q1" })).toEqual({
      eventId: "ev",
      enrollmentId: "e1",
      questId: "q1",
      reason: "Helped out",
    });
  });
});

describe("refusalSaid", () => {
  it("names the cap an over-cap refusal crossed", () => {
    expect(refusalSaid("over_cap", { cap: "each", limit: 200, left: 450 })).toEqual({
      key: "awards.overEach",
      params: { limit: "200" },
    });
    expect(refusalSaid("over_cap", { cap: "day", limit: 500, left: 50 })).toEqual({
      key: "awards.overDay",
      params: { left: "50" },
    });
  });

  it("says to wait after too many finds", () => {
    expect(refusalSaid("too_many_attempts", {})).toEqual({
      key: "operator.award.tooMany",
      params: {},
    });
  });

  it("leaves any other refusal, and a malformed over-cap one, to the API's message", () => {
    expect(refusalSaid("self_award", {})).toBeUndefined();
    expect(refusalSaid("over_cap", {})).toBeUndefined();
    expect(refusalSaid("over_cap", { cap: "day" })).toBeUndefined();
    expect(refusalSaid("over_cap", { cap: "day", limit: 5 })).toBeUndefined();
    expect(refusalSaid("over_cap", { cap: "each", left: 5 })).toBeUndefined();
  });
});
