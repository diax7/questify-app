import { describe, expect, it } from "vitest";
import {
  coinsFor,
  enterDelay,
  evenly,
  paperWay,
  rowOffset,
  scatter,
  throwPath,
} from "#src/motion/plan.ts";

/** When each item of a list this long has its turn. */
const turns = (count: number) =>
  Array.from({ length: count }, (_, index) => enterDelay(evenly(index, count), 45));

describe("enterDelay", () => {
  it("staggers the first items and lets a long list arrive together", () => {
    expect(enterDelay(0, 45)).toBe(0);
    expect(enterDelay(3, 45)).toBe(135);
    expect(enterDelay(7, 45)).toBe(315);
    expect(enterDelay(60, 45)).toBe(315);
  });
  it("never waits a negative time", () => {
    expect(enterDelay(-2, 45)).toBe(0);
  });
  it("lets every item of a list have its own turn when the list says how long it is", () => {
    expect(turns(3)).toEqual([0, 45, 90]);
    expect(turns(1)).toEqual([0]);
    const eleven = turns(11);
    expect(eleven.at(-1)).toBeCloseTo(315);
    const gaps = eleven.slice(1).map((turn, index) => turn - (eleven[index] ?? 0));
    for (const gap of gaps) expect(gap).toBeCloseTo(31.5);
  });
});

describe("paperWay", () => {
  const PIECES = Array.from({ length: 26 }, (_, index) => ({
    side: scatter(index, 1),
    delay: scatter(index, 2) * 0.32,
    sway: scatter(index, 3) - 0.5,
  }));

  it("falls over the whole width, and swings a little", () => {
    const [piece = { side: 0, delay: 0, sway: 0 }] = PIECES;
    const { side, at, drift } = paperWay(piece, null);
    expect(side).toBe(piece.side);
    expect(at).toEqual([piece.delay, (1 + piece.delay) / 2, 1]);
    for (const far of drift) expect(Math.abs(far)).toBeLessThan(0.12);
  });

  it("keeps out of the middle until it is past what stands there, and then drifts in from its side", () => {
    for (const past of [0.3, 0.6])
      for (const piece of PIECES) {
        const { side, at, drift } = paperWay(piece, past);
        const [set = 0, under = 0, end = 0] = drift;
        const [, passes = 0] = at;
        expect(passes).toBeGreaterThan(piece.delay + past * (1 - piece.delay));
        for (const far of [side + set, side + under])
          expect(far < 0.13 || far > 0.84, `${piece.side}: ${far}`).toBe(true);
        expect(Math.sign(end)).toBe(piece.side < 0.5 ? 1 : -1);
      }
  });
});

describe("scatter", () => {
  it("is repeatable, within 0 to 1, and different between pieces", () => {
    const values = Array.from({ length: 24 }, (_, index) => scatter(index, 2));
    expect(values).toEqual(Array.from({ length: 24 }, (_, index) => scatter(index, 2)));
    expect(values.every((value) => value >= 0 && value < 1)).toBe(true);
    expect(new Set(values.map((value) => value.toFixed(4))).size).toBeGreaterThan(20);
  });
});

describe("throwPath", () => {
  it("starts and ends on the two points and rises above both", () => {
    const path = throwPath({ x: 40, y: 300 }, { x: 320, y: 60 }, 0.5);
    expect([path.x[0], path.y[0]]).toEqual([40, 300]);
    expect([path.x[2], path.y[2]]).toEqual([320, 60]);
    expect(path.y[1]).toBeLessThan(60);
  });
  it("keeps every coin whole in the picture when it is thrown to its upper edge", () => {
    for (const bend of [-1, -0.3, 0, 1])
      expect(throwPath({ x: 40, y: 420 }, { x: 333, y: 28 }, bend).y).toEqual([420, 16, 28]);
  });
  it("bends to either side", () => {
    const left = throwPath({ x: 0, y: 0 }, { x: 0, y: 100 }, -1);
    const right = throwPath({ x: 0, y: 0 }, { x: 0, y: 100 }, 1);
    expect(left.x[1]).toBeLessThan(0);
    expect(right.x[1]).toBeGreaterThan(0);
  });
});

describe("coinsFor", () => {
  it("throws nothing for nothing, at least three for a win and never more than nine", () => {
    expect(coinsFor(0)).toBe(0);
    expect(coinsFor(-5)).toBe(0);
    expect(coinsFor(1)).toBe(3);
    expect(coinsFor(50)).toBe(6);
    expect(coinsFor(100_000)).toBe(9);
  });
});

describe("rowOffset", () => {
  it("places a row where it was before the order changed", () => {
    expect(rowOffset(5, 2, 60)).toBe(180);
    expect(rowOffset(2, 5, 60)).toBe(-180);
  });
  it("leaves new rows and rows that stayed where they are", () => {
    expect(rowOffset(undefined, 4, 60)).toBe(0);
    expect(rowOffset(4, 4, 60)).toBe(0);
  });
});
