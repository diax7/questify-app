import { describe, expect, it } from "vitest";
import { GATE, UNITS } from "#src/story/finish-view.ts";
import { heightOf, liesAt, nightStage, storyViews, wholeNight } from "#src/story/night-stage.ts";
import type { StoryPage } from "#src/story/story-pages.ts";

const PAGES: readonly StoryPage[] = ["cover", "lanterns", "place", "souvenirs", "picture"];
const PHONES = [
  { width: 320, height: 640, top: 0, bottom: 0 },
  { width: 390, height: 844, top: 47, bottom: 34 },
  { width: 430, height: 932, top: 59, bottom: 34 },
] as const;
const TABLETS = [
  { width: 820, height: 1180, top: 24, bottom: 20 },
  { width: 1280, height: 800, top: 0, bottom: 0 },
] as const;

describe("nightStage", () => {
  it("fills a phone, and stands like a picture in the middle of a larger window", () => {
    for (const { width, height } of PHONES)
      expect(nightStage({ width, height }).frame).toEqual({
        width,
        height,
        x: 0,
        y: 0,
        framed: false,
      });
    for (const { width, height } of TABLETS) {
      const { frame } = nightStage({ width, height });
      expect(frame).toMatchObject({ width: 560, y: 18, height: height - 36, framed: true });
      expect(frame.x * 2 + frame.width).toBe(width);
    }
  });

  it("stays upright in a low and wide window, so there is a sky over the town", () => {
    const { frame } = nightStage({ width: 1366, height: 650 });
    expect(frame).toMatchObject({ height: 614, framed: true });
    expect(frame.width).toBeLessThan(frame.height);
    expect(frame.x * 2 + frame.width).toBe(1366);
  });
});

describe("wholeNight", () => {
  it("has the town at its foot, and never cuts the moon: all of it is seen, or nothing", () => {
    for (const { width, height } of [
      ...PHONES,
      ...TABLETS,
      { width: 412, height: 915 },
      { width: 360, height: 800 },
      { width: 412, height: 732 },
    ]) {
      const stage = nightStage({ width, height });
      const { frame } = stage;
      const lies = liesAt(stage, wholeNight(stage));
      expect(lies.y + lies.height).toBeCloseTo(frame.y + frame.height);
      const side = ((frame.x + frame.width - lies.x) / lies.width) * UNITS.width;
      expect(side <= 317.001 || side >= 332.999, `${width}: ${side}`).toBe(true);
    }
  });
});

describe("storyViews", () => {
  it("gives the camera a place for every page, and never enlarges what is drawn", () => {
    for (const { top, bottom, ...window } of [...PHONES, ...TABLETS]) {
      const { night, on, framed } = storyViews(nightStage(window), PAGES, { top, bottom });
      expect(on).toHaveLength(PAGES.length);
      expect(on.at(-1)).toBe(framed);
      for (const { scale } of [night, ...on]) expect(scale).toBeLessThanOrEqual(1.0001);
    }
  });

  it("frames the whole picture between the line at the top and the button", () => {
    for (const { top, bottom, ...window } of [...PHONES, ...TABLETS]) {
      const stage = nightStage(window);
      const lies = liesAt(stage, storyViews(stage, PAGES, { top, bottom }).framed);
      expect(lies.height / lies.width).toBeCloseTo(UNITS.height / UNITS.width);
      expect(lies.y).toBeGreaterThanOrEqual(stage.frame.y + top + 56);
      expect(lies.y + lies.height).toBeLessThanOrEqual(window.height - stage.frame.y - bottom - 90);
      expect(lies.x).toBeGreaterThanOrEqual(stage.frame.x + 24);
      // A picture that is too small to read would not make anybody want to post it.
      if (!stage.frame.framed) expect(lies.width).toBeGreaterThan(window.width * 0.7);
    }
  });

  it("stands still while the lanterns rise from the lit gate, in the middle over the button", () => {
    for (const { top, bottom, ...window } of PHONES) {
      const stage = nightStage(window);
      const { night, on } = storyViews(stage, PAGES, { top, bottom });
      expect([on[1], on[2]]).toEqual([night, night]);
      expect(heightOf(stage, night, GATE.y)).toBeLessThan(window.height - bottom - 72);
      const lies = liesAt(stage, night);
      expect(lies.x + (GATE.x / UNITS.width) * lies.width).toBeCloseTo(window.width / 2);
      // The moon would hang in the line at the top.
      expect(heightOf(stage, night, 40)).toBeLessThanOrEqual(0);
    }
  });
});
