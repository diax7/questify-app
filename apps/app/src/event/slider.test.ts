import { describe, expect, it } from "vitest";
import { placeOf, slideAt, slideRange } from "#src/event/slider.ts";

/** Where a slide stands when the row is at `place`: the straight line between the two nearest points of its range. */
function standsAt(index: number, count: number, place: number): number {
  const { inputRange, outputRange } = slideRange(index, count);
  const to = inputRange.findIndex((edge) => edge >= place);
  if (to <= 0) return outputRange[0] ?? Number.NaN;
  const [from = 0, until = 0] = [inputRange[to - 1], inputRange[to]];
  const [first = 0, last = 0] = [outputRange[to - 1], outputRange[to]];
  return first + ((place - from) / (until - from)) * (last - first);
}

describe("a row of slides that goes round", () => {
  it.each([2, 3, 4, 5, 6])("has one slide in view and its neighbours beside it, of %i", (count) => {
    for (let place = 0; place < count; place += 1) {
      const stands = Array.from({ length: count }, (_, index) => standsAt(index, count, place));
      expect(stands.filter((away) => Math.abs(away) < 1e-6)).toHaveLength(1);
      expect(stands[place]).toBeCloseTo(0);
      expect(stands[(place + 1) % count]).toBeCloseTo(count === 2 ? -1 : 1);
      expect(stands.every((away) => Math.abs(away) <= count / 2 + 1e-6)).toBe(true);
    }
  });

  it.each([2, 3, 5])("moves from the last of %i on to the first without a gap", (count) => {
    const place = count - 0.4;
    expect(standsAt(count - 1, count, place)).toBeCloseTo(-0.6);
    expect(standsAt(0, count, place)).toBeCloseTo(0.4);
  });

  it("gives every range edges that only rise, as a phone's animation asks", () => {
    for (const count of [2, 3, 4, 5, 8])
      for (let index = 0; index < count; index += 1) {
        const { inputRange, outputRange } = slideRange(index, count);
        expect(inputRange).toHaveLength(outputRange.length);
        expect([...inputRange].sort((a, b) => a - b)).toEqual(inputRange);
      }
  });

  it("knows the slide in view however far the row has gone, both ways", () => {
    expect(slideAt(7, 3)).toBe(1);
    expect(slideAt(-1, 3)).toBe(2);
    expect(slideAt(0, 1)).toBe(0);
  });

  it("goes the short way round to a slide", () => {
    expect(placeOf(2, 6, 3)).toBe(5);
    expect(placeOf(1, 6, 3)).toBe(7);
    expect(placeOf(0, 6, 3)).toBe(6);
    expect(placeOf(0, 4, 5)).toBe(5);
  });
});
