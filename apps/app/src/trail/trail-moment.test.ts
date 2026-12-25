import { describe, expect, it } from "vitest";
import { MOMENT, SPANS, runOf, stoneSpan } from "#src/trail/trail-moment.ts";

const steps = (count: number) => Array.from({ length: count }, (_, step) => stoneSpan(step, count));

describe("the moment a lantern catches light", () => {
  it("goes from the seal to the lamp, along the road and to the next stop, and ends in time", () => {
    expect(SPANS.lamp[0]).toBe(SPANS.seal[1]);
    expect(SPANS.road[0]).toBe(SPANS.lamp[0]);
    expect(SPANS.next[0]).toBe(SPANS.road[1]);
    expect(MOMENT).toBe(SPANS.next[1]);
    expect(MOMENT).toBeLessThanOrEqual(1300);
  });

  it("lights the stones one after another, and the last one before the light arrives", () => {
    for (const count of [1, 2, 7, 12, 40]) {
      const spans = steps(count);
      expect(spans[0]?.[0]).toBe(SPANS.road[0]);
      expect(spans.at(-1)?.[1]).toBeLessThanOrEqual(SPANS.road[1]);
      spans.slice(1).forEach(([from], index) => {
        expect(from).toBeGreaterThan(spans[index]?.[0] ?? Number.POSITIVE_INFINITY);
      });
    }
  });

  it("lets a short road burn at the pace of a step", () => {
    const [first, second] = steps(4);
    expect((second?.[0] ?? 0) - (first?.[0] ?? 0)).toBe(45);
  });
});

describe("the light on its way", () => {
  it("leaves the lamp and arrives at the next stop, over every stone, at one speed", () => {
    const run = runOf(
      { x: 0, y: 0 },
      [
        { x: 30, y: 40 },
        { x: 30, y: 90 },
      ],
      { x: 30, y: 190 },
    );
    expect(run.x).toEqual([0, 30, 30, 30]);
    expect(run.y).toEqual([0, 40, 90, 190]);
    const [start, end] = SPANS.road;
    const share = (end - start) / 200;
    expect(run.times).toEqual([start, start + 50 * share, start + 100 * share, end]);
  });

  it("stands still where there is no road", () => {
    const run = runOf({ x: 5, y: 5 }, [], { x: 5, y: 5 });
    expect(run.times).toEqual([SPANS.road[0], SPANS.road[0]]);
  });
});
