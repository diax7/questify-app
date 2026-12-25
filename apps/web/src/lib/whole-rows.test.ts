import { describe, expect, it } from "vitest";
import { fewRows, wholeRows } from "#src/lib/whole-rows.ts";

const rows = (count: number, height = 52) => Array.from({ length: count }, () => height);

describe("a list in a column that is only so high", () => {
  it("shows every row where all of them fit, and needs no button for that", () => {
    expect(wholeRows({ rows: rows(6), free: 312, more: 44 })).toBe(6);
  });

  it("ends on a whole row and leaves room for the button", () => {
    expect(wholeRows({ rows: rows(9), free: 400, more: 44 })).toBe(6);
    expect(wholeRows({ rows: rows(9), free: 408, more: 44 })).toBe(7);
  });

  it("hides one row where only one is too many", () => {
    expect(wholeRows({ rows: rows(6), free: 311, more: 44 })).toBe(5);
  });

  it("counts rows of two lines by their own height", () => {
    expect(wholeRows({ rows: [52, 72, 52, 72, 52], free: 250, more: 44 })).toBe(3);
  });

  it("shows one row however little room there is, and none of an empty list", () => {
    expect(wholeRows({ rows: rows(3), free: 20, more: 44 })).toBe(1);
    expect(wholeRows({ rows: [], free: 100, more: 44 })).toBe(0);
  });
});

describe("a list with as much room as it likes", () => {
  it("starts with a few rows, and with all of them where a button would hide only one", () => {
    expect([5, 6, 7, 8, 20].map((count) => fewRows(count, 6))).toEqual([5, 6, 7, 6, 6]);
  });
});
