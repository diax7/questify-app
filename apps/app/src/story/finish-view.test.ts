import { describe, expect, it } from "vitest";
import {
  UNITS,
  framedIn,
  seenFrom,
  type Shot,
  type Size,
  type View,
} from "#src/story/finish-view.ts";
import { CLOSE } from "#src/story/story-pages.ts";

const PHONES: readonly Size[] = [
  { width: 320, height: 640 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 412, height: 732 },
];
const SHOTS: readonly Shot[] = [
  ...Object.values(CLOSE),
  { x: 0.5, y: 1, zoom: 1 },
  { x: 0, y: 0, zoom: 1.4 },
  { x: 1, y: 1, zoom: 0.5 },
];
/** The painting as large as it is drawn: here so that it just fills the window. */
const boxFor = ({ width, height }: Size): Size => {
  const unit = Math.max(width / UNITS.width, height / UNITS.height);
  return { width: UNITS.width * unit, height: UNITS.height * unit };
};
/** Where the painting's edges are in the window then. */
const edges = (box: Size, window: Size, { x, y, scale }: View) => {
  const [wide, high] = [box.width * scale, box.height * scale];
  const left = (window.width - wide) / 2 + x;
  const top = (window.height - high) / 2 + y;
  return { left, top, right: left + wide, foot: top + high };
};
const OFF = 0.001;

describe("seenFrom", () => {
  it("never shows an edge of the painting, from any shot", () => {
    for (const window of PHONES) {
      const box = boxFor(window);
      for (const shot of SHOTS) {
        const seen = edges(box, window, seenFrom(box, window, shot));
        expect(seen.left).toBeLessThanOrEqual(OFF);
        expect(seen.top).toBeLessThanOrEqual(OFF);
        expect(seen.right).toBeGreaterThanOrEqual(window.width - OFF);
        expect(seen.foot).toBeGreaterThanOrEqual(window.height - OFF);
      }
    }
  });

  it("has what a shot looks at in the middle of the window", () => {
    const window = { width: 390, height: 844 };
    const box = boxFor(window);
    const { left, top, right, foot } = edges(
      box,
      window,
      seenFrom(box, window, { x: 0.45, y: 0.6, zoom: 1.6 }),
    );
    expect(left + (right - left) * 0.45).toBeCloseTo(195);
    expect(top + (foot - top) * 0.6).toBeCloseTo(422);
  });
});

describe("framedIn", () => {
  it("shows the whole painting between the line and the foot, with night on both sides", () => {
    for (const window of PHONES) {
      const box = boxFor(window);
      const seen = edges(box, window, framedIn(box, window, { top: 90, bottom: 110 }));
      expect(seen.top).toBeGreaterThanOrEqual(90 - OFF);
      expect(seen.foot).toBeLessThanOrEqual(window.height - 110 + OFF);
      expect(seen.left).toBeGreaterThanOrEqual(24 - OFF);
      expect(seen.left).toBeCloseTo(window.width - seen.right);
    }
  });
});
