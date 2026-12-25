import { describe, expect, it } from "vitest";
import { OPENED, goesAside, turned } from "#src/story/turning.ts";

describe("turned", () => {
  it("goes one page on or back, and says which way and whether the page is new", () => {
    const second = turned(OPENED, 1, 4);
    expect(second).toEqual({ index: 1, furthest: 1, way: 1, first: true });
    const back = turned(second, -1, 4);
    expect(back).toEqual({ index: 0, furthest: 1, way: -1, first: false });
    expect(turned(back, 1, 4)).toEqual({ index: 1, furthest: 1, way: 1, first: false });
  });

  it("stops at both ends", () => {
    expect(turned(OPENED, -1, 4)).toBe(OPENED);
    const last = { index: 3, furthest: 3, way: 1, first: true } as const;
    expect(turned(last, 1, 4)).toBe(last);
  });
});

describe("goesAside", () => {
  it("knows a turn of the page from a scroll and from a finger that trembles", () => {
    expect(goesAside(40, 5)).toBe(true);
    expect(goesAside(-40, 5)).toBe(true);
    expect(goesAside(6, 0)).toBe(false);
    expect(goesAside(30, 40)).toBe(false);
  });
});
