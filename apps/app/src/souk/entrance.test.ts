import { describe, expect, it } from "vitest";
import { clothOf, entranceOf } from "#src/souk/entrance.ts";

/** Where these stand in the painted lane, as shares of its height. */
const LAMP = 0.136;
const GATE = { top: 0.235, foot: 0.35 } as const;

/** What the page leaves for the lane on phones of 320×640, 375×667, 390×844 and 430×932. */
const PHONES = [
  { width: 320, height: 392 },
  { width: 375, height: 419 },
  { width: 390, height: 596 },
  { width: 430, height: 684 },
] as const;

describe("the entrance of the lane", () => {
  it("leaves the screen of a small phone to the prizes", () => {
    expect(entranceOf(PHONES[0]).cards).toBe(100);
    expect(entranceOf(PHONES[1]).cards).toBe(100);
    expect(entranceOf(PHONES[2]).cards).toBe(138);
    expect(entranceOf(PHONES[3]).cards).toBe(159);
  });

  it.each(PHONES)(
    "shows the lamps under the cloth and the whole gate over the cards ($width)",
    (size) => {
      const { scene, cards } = entranceOf(size);
      expect(scene.height * LAMP).toBeGreaterThanOrEqual(clothOf(size));
      expect(scene.height * GATE.top).toBeGreaterThan(clothOf(size) + 20);
      expect(scene.height * GATE.foot).toBeLessThan(cards - 10);
    },
  );

  it("is never narrower than the page, and keeps its panorama on a wide one", () => {
    for (const width of [320, 390, 480, 599, 600, 820, 1120])
      for (const height of [300, 392, 596, 900])
        expect(entranceOf({ width, height }).scene.width).toBeGreaterThanOrEqual(width);
    expect(entranceOf({ width: 820, height: 725 })).toEqual({
      scene: { width: 840, height: 420 },
      cards: 189,
    });
  });
});
