import { describe, expect, it } from "vitest";
import {
  holdsData,
  readRehearsal,
  rehearsalActionPath,
  type RehearsalView,
} from "#src/lib/rehearsal.ts";

const EMPTY = { accounts: 0, completions: 0, points: 0, reservations: 0, flags: 0 };
const VIEW: RehearsalView = {
  code: "ABCD-2345",
  open: true,
  cap: 25,
  now: EMPTY,
  firstPlayAt: null,
  erasedAt: null,
  erased: null,
  wipedAtGoLive: null,
};

describe("readRehearsal", () => {
  it("reads the card", () => {
    expect(readRehearsal(VIEW)).toEqual(VIEW);
    expect(
      readRehearsal({ ...VIEW, code: null, open: false, erased: { ...EMPTY, accounts: 2 } }),
    ).toBeDefined();
  });

  it("refuses another shape, field by field", () => {
    for (const broken of [
      null,
      "card",
      { ...VIEW, code: 1 },
      { ...VIEW, open: "yes" },
      { ...VIEW, cap: "25" },
      { ...VIEW, now: { ...EMPTY, flags: "0" } },
      { ...VIEW, now: null },
      { ...VIEW, firstPlayAt: 1 },
      { ...VIEW, erasedAt: 1 },
      { ...VIEW, erased: { accounts: 1 } },
      { ...VIEW, wipedAtGoLive: 1 },
    ]) {
      expect(readRehearsal(broken)).toBeUndefined();
    }
  });

  it.each([
    ["code", 1],
    ["open", "yes"],
    ["cap", "25"],
    ["now", null],
    ["firstPlayAt", 5],
    ["erasedAt", false],
    ["erased", "none"],
    ["wipedAtGoLive", {}],
  ] as const)("refuses a card whose %s is %j, and one that lacks it", (field, wrong) => {
    expect(readRehearsal({ ...VIEW, [field]: wrong })).toBeUndefined();
    const { [field]: _left, ...without } = VIEW;
    expect(readRehearsal(without)).toBeUndefined();
  });
});

describe("holdsData", () => {
  it("is false only when every count is zero", () => {
    expect(holdsData(EMPTY)).toBe(false);
    for (const key of ["accounts", "completions", "points", "reservations", "flags"] as const) {
      expect(holdsData({ ...EMPTY, [key]: 1 })).toBe(true);
    }
  });
});

describe("where a confirmed action goes", () => {
  it("is the address of the new code, or of the clean start", () => {
    expect(rehearsalActionPath("/rehearsal", "rotate")).toBe("/rehearsal/code");
    expect(rehearsalActionPath("/rehearsal", "erase")).toBe("/rehearsal/erase");
  });
});
