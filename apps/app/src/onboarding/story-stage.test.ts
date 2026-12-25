import { describe, expect, it } from "vitest";
import { heightOf } from "#src/event/stage.ts";
import { ROAD } from "#src/event/town-light.ts";
import { FIRST_LANTERN, LOW, storyStage } from "#src/onboarding/story-stage.ts";

const WINDOWS = [
  { width: 320, height: 568 },
  { width: 320, height: 640 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 820, height: 1180 },
  { width: 1280, height: 800 },
];

describe("the stage of the first minute", () => {
  it("fills the window with one picture and never shows the paper it ends in", () => {
    for (const window of WINDOWS) {
      const { frame, town } = storyStage(window, 0);
      expect(town.shape).toBe("tall");
      expect(town.width).toBeGreaterThanOrEqual(frame.width);
      // The picture itself reaches the bottom of the window, and the paper lies below it.
      expect(town.top + heightOf("tall", town.width)).toBeGreaterThanOrEqual(window.height);
      expect(town.height).toBeGreaterThanOrEqual(window.height + 200);
    }
  });

  it("is a framed picture in the middle of a large window", () => {
    expect(storyStage({ width: 390, height: 844 }, 47).frame).toEqual({
      width: 390,
      height: 844,
      framed: false,
    });
    expect(storyStage({ width: 1280, height: 800 }, 0).frame).toEqual({
      width: 560,
      height: 800,
      framed: true,
    });
  });

  it("hangs the lantern of the splash screen where the town has its first one", () => {
    const window = { width: 390, height: 844 };
    const { hop, town } = storyStage(window, 0);
    const [post = { x: 0, y: 0 }] = ROAD;
    // The picture is a little wider than the phone and stands in its middle.
    const left = (window.width - town.width) / 2;
    const height = heightOf("tall", town.width);
    expect(Math.abs(window.width / 2 + hop.x - (left + post.x * town.width))).toBeLessThan(1);
    expect(Math.abs(window.height / 2 + hop.y - (town.top + post.y * height))).toBeLessThan(1);
    expect(FIRST_LANTERN * hop.scale).toBeLessThan(48);
  });

  it("starts a title under the steps of the gate, with room for two lines, its picture and the buttons", () => {
    for (const window of WINDOWS) {
      const { gate, words, scene } = storyStage(window, 0);
      expect(words).toBeGreaterThan(gate.y);
      const [lines, buttons] = window.height < LOW ? [72, 140] : [82, 148];
      expect(words + lines + scene).toBeLessThanOrEqual(window.height - buttons);
    }
  });

  it("lets the invitation come out of the lantern in the gate, above the title", () => {
    for (const window of WINDOWS) {
      const { far, lines, scene, town, words } = storyStage(window, 0);
      const from = words + lines + scene / 2 - far;
      const lantern = town.top + (ROAD.at(-1)?.y ?? 0) * heightOf("tall", town.width);
      expect(Math.abs(from - lantern)).toBeLessThan(1);
      expect(from).toBeLessThan(words);
    }
  });

  it("gives a card's picture at most two fifths of a small phone and never the whole of a large one", () => {
    for (const window of WINDOWS) {
      const { scene, reach } = storyStage(window, 0);
      expect(scene).toBeLessThanOrEqual(window.height * 0.4);
      expect(scene).toBeLessThanOrEqual(268);
      expect(reach).toBeLessThanOrEqual(window.width - 48);
    }
  });
});
