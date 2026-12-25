import { describe, expect, it } from "vitest";
import { guideIn, heightOf, LAMPS, OVER_GUIDE, PAGE, stageFor, WIDEST } from "#src/event/stage.ts";

const phones = [
  [320, 568, 20],
  [360, 740, 24],
  [390, 844, 47],
  [430, 932, 59],
] as const;

describe("the stage of the town", () => {
  it.each(phones)("fills a %ix%i phone from edge to edge below the status bar", (w, h, top) => {
    const stage = stageFor({ width: w, height: h }, top);
    expect(stage).toMatchObject({ shape: "tall", width: w });
    expect(stage.height - stage.top).toBe(heightOf("tall", w));
    // The name starts under the gate, on the road, and leaves room for the fennec and the next step.
    expect(stage.words).toBeGreaterThan(top + 60);
    expect(stage.words).toBeLessThan(h * 0.4);
  });

  // Width, height, and what the phone keeps for itself at the top and at the bottom.
  const evenings = [
    [320, 640, 0, 0],
    [320, 640, 24, 24],
    [360, 740, 24, 24],
    [375, 667, 20, 0],
    [390, 844, 47, 34],
    [430, 932, 59, 34],
  ] as const;

  it.each(evenings)(
    "leaves the button of the next step whole above the bar on a %ix%i phone",
    (width, height, top, bottom) => {
      const stage = stageFor({ width, height }, top, bottom);
      const guide = guideIn(stage);
      // Two lines of the name with the facts, the fennec, and the card down to the end of its button.
      expect(stage.words + 107 + OVER_GUIDE + guide + 196).toBeLessThanOrEqual(stage.floor);
      expect(guide).toBeGreaterThanOrEqual(54);
      // The round button stands 16 out of the bar, which takes 73 where the phone has no edge of its own.
      expect(stage.floor).toBe(height - 69 - Math.max(4, bottom) - 16 - 12);
    },
  );

  it("keeps the button in view under a long name and a long title: the fennec gives way, and leaves at last", () => {
    const small = stageFor({ width: 320, height: 640 }, 0);
    expect(guideIn(small, 107, 196)).toBeGreaterThanOrEqual(80);
    const long = guideIn(small, 107, 218);
    expect(long).toBeGreaterThanOrEqual(54);
    expect(small.words + 107 + OVER_GUIDE + long + 218).toBeLessThanOrEqual(small.floor);
    // The longest title there can be, under three lines of the name: the button still stands whole over the round one.
    expect(guideIn(small, 128, 272)).toBe(0);
    expect(small.words + 128 + OVER_GUIDE + 272).toBeLessThanOrEqual(small.floor + 12 + 1);
  });

  it("lets the fennec grow where there is room, and keeps him where letters are too large for one screen", () => {
    const phone = stageFor({ width: 390, height: 844 }, 47, 34);
    expect(guideIn(phone, 80, 150)).toBe(phone.guide);
    expect(guideIn(phone, 200, 520)).toBe(84);
    // Over the square he has a place of his own.
    const desk = stageFor({ width: 1280, height: 800 }, 0);
    expect(guideIn(desk, 400, 900)).toBe(desk.guide);
  });

  it("shows the whole town where it is not in the way, and never more than the gate's towers go under the bar", () => {
    expect(stageFor({ width: 390, height: 844 }, 47, 34).top).toBe(67);
    for (const [width, height, top, bottom] of evenings) {
      const stage = stageFor({ width, height }, top, bottom);
      expect(stage.top).toBeGreaterThanOrEqual(top - 12);
    }
  });

  it.each(phones)("keeps the name of a %ix%i phone between the two lamps", (w, h, top) => {
    const { road } = stageFor({ width: w, height: h }, top);
    expect((w - road) / 2).toBeGreaterThanOrEqual(w * LAMPS.left);
    expect((w + road) / 2).toBeLessThanOrEqual(w * LAMPS.right);
    expect(road).toBeGreaterThan(w * 0.45);
  });

  it("shows the square on tablets and computers, never wider than the page", () => {
    expect(stageFor({ width: 768, height: 1024 }, 0)).toMatchObject({ shape: "wide", width: 732 });
    const desk = stageFor({ width: 1440, height: 900 }, 0);
    expect(desk.width).toBe(WIDEST - PAGE * 2);
    expect(desk.height).toBe(480);
    expect(desk.road).toBe(620);
    // The bottom of the picture, where the lanterns stand, is always whole.
    expect(desk.top + heightOf("wide", desk.width)).toBe(desk.height);
  });
});
