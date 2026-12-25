import { describe, expect, it } from "vitest";
import { GATE } from "#src/story/finish-view.ts";
import { WAY, wayAlong, wayOver, wayUp } from "#src/story/rising.ts";

const spot = { x: 60, y: 140 };

describe("wayUp", () => {
  it("begins in the gate, small and unseen, and ends in its place at its full size", () => {
    const way = wayUp(GATE, spot);
    expect(way.x[0]).toBeCloseTo(GATE.x - spot.x);
    expect(way.y[0]).toBeCloseTo(GATE.y - spot.y);
    expect(way.seen[0]).toBe(0);
    expect(way.scale[0]).toBeLessThan(0.5);
    expect([way.x.at(-1), way.y.at(-1), way.scale.at(-1), way.seen.at(-1)]).toEqual([0, 0, 1, 1]);
    for (const steps of Object.values(way)) expect(steps).toHaveLength(WAY.length);
  });

  it("only rises, and slower and slower", () => {
    const { y } = wayUp(GATE, spot);
    const speeds = WAY.slice(1).map((at, index) => {
      const [from, to, before] = [y[index] ?? 0, y[index + 1] ?? 0, WAY[index] ?? 0];
      return (from - to) / (at - before);
    });
    expect(speeds.every((speed) => speed > 0)).toBe(true);
    expect(speeds).toEqual(speeds.toSorted((a, b) => b - a));
  });
});

describe("wayAlong", () => {
  const line = [
    { x: 0, y: 300 },
    { x: 100, y: 300 },
    { x: 100, y: 100 },
  ];

  it("follows the line to its place on it, round every bend, and grows on the way", () => {
    const { at, x, y, scale, seen } = wayAlong(line, 0.5, 0.2);
    // Half of the length is 50 up the second piece.
    expect([x[0], y[0]]).toEqual([-100, 50]);
    expect([x.at(-1), y.at(-1), scale.at(-1), seen.at(-1)]).toEqual([0, 0, 1, 1]);
    expect(scale[0]).toBe(0.2);
    at.forEach((_moment, index) => {
      const onFirst = y[index] === 50;
      const onSecond = Math.abs(x[index] ?? 1) < 0.001;
      expect(onFirst || onSecond).toBe(true);
    });
    for (const stops of [x, y, scale, seen]) expect(stops).toHaveLength(at.length);
  });
});

describe("wayOver", () => {
  it("goes from one place in the sky to another, in sight all the way, and gets as large as it is there", () => {
    const from = { x: 80, y: 300, size: 16 };
    const { at, x, y, scale, seen } = wayOver(from, { ...spot, size: 32 });
    expect([x[0], y[0], scale[0]]).toEqual([20, 160, 0.5]);
    expect([x.at(-1), y.at(-1), scale.at(-1)]).toEqual([0, 0, 1]);
    expect(new Set(seen)).toEqual(new Set([1]));
    for (const stops of [x, y, scale, seen]) expect(stops).toHaveLength(at.length);
  });
});
