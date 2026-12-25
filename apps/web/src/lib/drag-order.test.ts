import { describe, expect, it } from "vitest";
import { asideOf, placeOver, scrollStep, type RowBox } from "#src/lib/drag-order.ts";

/** Four rows; the second is twice as high as the others. */
const ROWS: readonly RowBox[] = [
  { top: 0, height: 60 },
  { top: 60, height: 120 },
  { top: 180, height: 60 },
  { top: 240, height: 60 },
];

describe("the place under a carried row", () => {
  it("is its own until it covers half a neighbour", () => {
    expect(placeOver(ROWS, 2, 0)).toBe(2);
    expect(placeOver(ROWS, 2, 29)).toBe(2);
    expect(placeOver(ROWS, 2, 31)).toBe(3);
    expect(placeOver(ROWS, 2, -59)).toBe(2);
    expect(placeOver(ROWS, 2, -61)).toBe(1);
  });

  it("is the first or the last, however far it is pulled", () => {
    expect(placeOver(ROWS, 3, -9_000)).toBe(0);
    expect(placeOver(ROWS, 0, 9_000)).toBe(3);
    expect(placeOver([], 0, 10)).toBe(0);
  });
});

describe("the rows that make way", () => {
  it("move by the height of the carried one, and only those between its two places", () => {
    expect(asideOf(ROWS, 1, 3)).toEqual([0, 0, -120, -120]);
    expect(asideOf(ROWS, 3, 1)).toEqual([0, 60, 60, 0]);
    expect(asideOf(ROWS, 2, 2)).toEqual([0, 0, 0, 0]);
  });
});

describe("scrolling while a row is held", () => {
  it("runs at the window's edges, faster the nearer, and never away from them", () => {
    expect(scrollStep(400, 800, 90)).toBe(0);
    expect(scrollStep(80, 800, 90)).toBeLessThan(0);
    expect(scrollStep(5, 800, 90)).toBeLessThan(scrollStep(80, 800, 90));
    expect(scrollStep(795, 800, 90)).toBeGreaterThan(scrollStep(720, 800, 90));
    expect(scrollStep(9_000, 800, 90)).toBe(14);
  });
});
