import { describe, expect, it } from "vitest";
import { pictureHeight } from "#src/explore/board-room.ts";
import { roadFor } from "#src/home/road.ts";

/** Where the first poster of a titled board begins on this phone. */
const on = (width: number, height: number, top = 0, bottom = 0) => ({
  first: roadFor({ width, height }, { top, bottom }, "roads").card + 22,
  end: height - bottom,
  most: 170,
});
/** Where the second poster ends: each has its edges and its days around the picture. */
const ends = (first: number, between: number, picture: number) =>
  first + 2 * (picture + 89) + between;

describe("the pictures on the board of Explore", () => {
  it("leave two events whole over the scan button, on a phone with a notch too", () => {
    for (const phone of [on(390, 844), on(390, 844, 47, 34), on(430, 932, 59, 34)]) {
      const picture = pictureHeight({ ...phone, parts: [3] });
      expect(picture).toBeGreaterThanOrEqual(116);
      expect(ends(phone.first, 14, picture)).toBeLessThanOrEqual(phone.end - 89);
    }
  });

  it("count the title between two parts", () => {
    const phone = on(390, 844);
    const picture = pictureHeight({ ...phone, parts: [1, 2] });
    expect(picture).toBeLessThan(pictureHeight({ ...phone, parts: [2, 1] }));
    expect(ends(phone.first, 72, picture)).toBeLessThanOrEqual(phone.end - 89);
  });

  it("stay large where two do not fit, and for an event that hangs alone", () => {
    expect(pictureHeight({ ...on(320, 568, 20), parts: [3] })).toBe(170);
    expect(pictureHeight({ ...on(390, 844), parts: [1] })).toBe(170);
    expect(pictureHeight({ ...on(390, 844), parts: [] })).toBe(170);
    expect(pictureHeight({ ...on(390, 1400), parts: [3] })).toBe(170);
  });
});
