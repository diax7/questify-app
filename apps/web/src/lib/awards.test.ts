import { describe, expect, it } from "vitest";
import {
  capProblem,
  kindKey,
  movedBy,
  pointsOf,
  readCaps,
  readRecord,
  readReport,
  reasonOk,
  reportAmount,
  signed,
  whoOf,
  wholeNumber,
} from "#src/lib/awards.ts";
import { translatorFor } from "#src/lib/language.ts";

const t = translatorFor("en");

describe("awards helpers", () => {
  it("labels each kind and falls back for an unknown one", () => {
    expect(kindKey("removal")).toBe("awards.kind.removal");
    expect(kindKey("bonus")).toBe("awards.kind.bonus");
    expect(kindKey("redeem_return")).toBe("awards.kind.redeemReturn");
    expect(kindKey("future_kind")).toBe("history.other");
  });

  it("signs a report line: a removal subtracts, an adjust keeps its own sign, the rest add (T-604)", () => {
    expect(kindKey("adjust")).toBe("awards.kind.adjust");
    expect(reportAmount({ kind: "removal", points: 200, balanceDelta: -200 })).toEqual({
      sign: "−",
      size: 200,
    });
    expect(reportAmount({ kind: "adjust", points: -30, balanceDelta: -30 })).toEqual({
      sign: "−",
      size: 30,
    });
    expect(reportAmount({ kind: "adjust", points: 50, balanceDelta: 0 })).toEqual({
      sign: "+",
      size: 50,
    });
    expect(reportAmount({ kind: "award", points: 10, balanceDelta: 10 })).toEqual({
      sign: "+",
      size: 10,
    });
    expect(reportAmount({ kind: "quest", points: 25, balanceDelta: 25 })).toEqual({
      sign: "+",
      size: 25,
    });
  });

  it("shows an adjust that moved only the balance by its balance change, not as +0", () => {
    expect(reportAmount({ kind: "adjust", points: 0, balanceDelta: 12 })).toEqual({
      sign: "+",
      size: 12,
    });
    expect(reportAmount({ kind: "adjust", points: 0, balanceDelta: -7 })).toEqual({
      sign: "−",
      size: 7,
    });
  });

  it("names the operator by username, else the staff email, else nobody", () => {
    expect(whoOf({ operator: "sara", staff: null })).toBe("@sara");
    expect(whoOf({ operator: null, staff: "lead@team.sa" })).toBe("lead@team.sa");
    expect(whoOf({ operator: null, staff: null })).toBeNull();
  });

  it("takes whole points from 1 to 100000", () => {
    expect(pointsOf(" 50 ")).toBe(50);
    expect(pointsOf("1")).toBe(1);
    expect(pointsOf("100000")).toBe(100000);
    expect(pointsOf("0")).toBeUndefined();
    expect(pointsOf("100001")).toBeUndefined();
    expect(pointsOf("2.5")).toBeUndefined();
    expect(pointsOf("")).toBeUndefined();
  });

  it("takes the digits of an Arabic keyboard, and never more than it is told", () => {
    expect(pointsOf("٤٠")).toBe(40);
    expect(wholeNumber("1000000", 1_000_000)).toBe(1_000_000);
    expect(wholeNumber("1000001", 1_000_000)).toBeUndefined();
    expect(wholeNumber("-3", 10)).toBeUndefined();
    expect(wholeNumber("ten", 10)).toBeUndefined();
  });

  it("takes a reason of 1 to 300 characters after trimming", () => {
    expect(reasonOk("  ")).toBe(false);
    expect(reasonOk("a")).toBe(true);
    expect(reasonOk("a".repeat(300))).toBe(true);
    expect(reasonOk("a".repeat(301))).toBe(false);
  });

  it("words an over-the-cap answer and leaves every other answer alone", () => {
    expect(
      capProblem({ code: "over_cap", details: { cap: "each", limit: 200, left: 450 } }, t),
    ).toBe("This is over the limit of 200 per award. Enter 200 or less.");
    expect(capProblem({ code: "over_cap", details: { cap: "day", limit: 500, left: 50 } }, t)).toBe(
      "You have 50 left today.",
    );
    expect(capProblem({ code: "over_cap" }, t)).toBeUndefined();
    expect(capProblem({ code: "reason_required", details: {} }, t)).toBeUndefined();
    expect(capProblem(null, t)).toBeUndefined();
    expect(capProblem("over_cap", t)).toBeUndefined();
  });
});

describe("the award report", () => {
  const caps = { each: 200, day: 500 };

  it("reads one page of it with the limits, and nothing from another shape", () => {
    const line = { id: "7", kind: "award", points: 20 };
    expect(readReport({ caps, awards: [line], nextCursor: "7" })).toEqual({
      rows: [line],
      next: "7",
      extra: caps,
    });
    expect(readReport({ awards: [line], nextCursor: null })).toBeUndefined();
    expect(readReport({ caps, nextCursor: null })).toBeUndefined();
  });

  it("reads the limits alone", () => {
    expect(readCaps({ caps, awards: [] })).toEqual(caps);
    expect(readCaps({ caps: { each: "200" } })).toBeUndefined();
    expect(readCaps(null)).toBeUndefined();
  });
});

describe("a player's record", () => {
  it("writes every change with its sign", () => {
    expect(signed(40, String)).toBe("+40");
    expect(signed(-12, String)).toBe("−12");
    expect(signed(0, String)).toBe("+0");
  });

  it("counts the score, or the balance alone for a prize that was reserved; a handover moves nothing", () => {
    expect(movedBy({ scoreDelta: 40, balanceDelta: 40 })).toBe(40);
    expect(movedBy({ scoreDelta: 0, balanceDelta: -120 })).toBe(-120);
    expect(movedBy({ scoreDelta: 0, balanceDelta: 0 })).toBe(0);
  });

  it("reads one page of it, and nothing from another shape", () => {
    const line = { id: "9", scoreDelta: 5 };
    expect(readRecord({ entries: [line], nextCursor: "9" })).toEqual({
      rows: [line],
      next: "9",
      extra: null,
    });
    expect(readRecord({ nextCursor: null })).toBeUndefined();
    expect(readRecord(null)).toBeUndefined();
  });
});
