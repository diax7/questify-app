import { describe, expect, it, vi } from "vitest";
import { MARK, markWidth, placeColumn, placeSize, placeWidth } from "#src/climb/columns.ts";

vi.mock("#src/art/registry.ts", () => ({ ART: {} }));

/** What a browser measures for these numbers in the heading font, in letters of 20 points. */
const MEASURED: Readonly<Record<string, number>> = {
  "7": 10,
  "10": 22,
  "99": 24,
  "100": 35,
  "248": 36,
  "888": 36,
  "1,248": 50,
  "8,888": 53,
  "12,345": 60,
};

const room = (...places: number[]): number => markWidth(placeColumn(places, "en"), 1);

describe("the room for a place", () => {
  it.each(Object.entries(MEASURED))("holds all of %s", (place, wide) => {
    expect(placeWidth(place)).toBeGreaterThanOrEqual((wide * placeSize(place)) / 20);
  });

  it("stays the same for the first hundred, and is as wide as the widest place of a list", () => {
    expect(room(4, 5, 10)).toBe(MARK);
    expect(room(4, 5, 99)).toBe(MARK);
    expect(room(4, 5, 248)).toBeGreaterThanOrEqual(36);
    expect(room(4, 5, 1248)).toBeGreaterThan(room(4, 5, 248));
    expect(markWidth(placeColumn([4, 248], "ar"), 1)).toBe(room(4, 248));
  });

  it("grows with the phone's text, as far as the number does", () => {
    const column = placeColumn([248], "en");
    expect(markWidth(column, 1.1)).toBeGreaterThan(markWidth(column, 1));
    expect(markWidth(column, 2)).toBe(markWidth(column, 1.2));
  });
});
