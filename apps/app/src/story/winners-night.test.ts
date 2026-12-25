import { describe, expect, it } from "vitest";
import { GATE, UNITS, type Size } from "#src/story/finish-view.ts";
import { heightOf, liesAt } from "#src/story/night-stage.ts";
import type { Middle } from "#src/story/scene.ts";
import { HILLS, SLIM } from "#src/story/sky.ts";
import { winnersNight, type WinnersNight } from "#src/story/winners-night.ts";

const WINDOWS = [
  { width: 320, height: 568, top: 0 },
  { width: 320, height: 640, top: 0 },
  { width: 375, height: 667, top: 20 },
  { width: 390, height: 844, top: 47 },
  { width: 430, height: 932, top: 59 },
  { width: 600, height: 760, top: 0 },
] as const;
/** The button at the foot, with its air. */
const FOOT = 66;

const nightOf = (window: Size & { top: number }, middle: Middle, lit = 14, rtl = false) =>
  winnersNight({
    size: { width: window.width, height: window.height },
    top: window.top,
    middle,
    lit,
    words: 76,
    beside: 78,
    rtl,
  });
/** All its lanterns, with the one that hangs in the middle. */
const allOf = ({ lights, lead }: WinnersNight) => (lead === null ? lights : [lead, ...lights]);
/** Where something in the sky lies in the window: its upper and its lower edge, and its sides. */
function edges(
  { stage, view }: WinnersNight,
  spot: Readonly<{ x: number; y: number; size: number }>,
  wide = 1,
) {
  const lies = liesAt(stage, view);
  const point = lies.width / UNITS.width;
  const [x, half] = [lies.x + spot.x * point, (spot.size * point) / 2];
  return {
    from: heightOf(stage, view, spot.y) - half,
    to: heightOf(stage, view, spot.y) + half,
    left: x - half * wide,
    right: x + half * wide,
  };
}

describe("winnersNight", () => {
  it("shows the lit gate over the button, and never cuts the moon", () => {
    for (const window of WINDOWS) {
      const { stage, view } = nightOf(window, "medal");
      expect(heightOf(stage, view, GATE.y)).toBeLessThan(window.height - FOOT);
      const lies = liesAt(stage, view);
      const side = ((window.width - lies.x) / lies.width) * UNITS.width;
      expect(side <= 318 || side >= 332, `${window.width}: ${side}`).toBe(true);
      expect(lies.x).toBeLessThanOrEqual(0.001);
      expect(lies.x + lies.width).toBeGreaterThanOrEqual(window.width - 0.001);
    }
  });

  it("hangs the medal and its words in the middle of the sky, clear of each other and of the hills", () => {
    for (const window of WINDOWS) {
      const night = nightOf(window, "medal");
      const medal = edges(night, night.middle);
      const hills = heightOf(night.stage, night.view, HILLS);
      expect(night.words.from).toBeGreaterThan(medal.to);
      expect(night.words.to).toBeLessThan(hills);
      const [over, under] = [medal.from - window.top - 24, hills - night.words.to];
      expect(Math.abs(over - under)).toBeLessThan(2);
      expect((medal.left + medal.right) / 2).toBeCloseTo(window.width / 2);
    }
  });

  it("keeps every lantern 24 points under the phone's edge, on its way as well", () => {
    for (const window of WINDOWS)
      for (const middle of ["medal", "number", "lantern"] as const) {
        const night = nightOf(window, middle);
        for (const { spot, way } of allOf(night))
          way.y.forEach((far, index) => {
            const now = { ...spot, y: spot.y + far, size: spot.size * (way.scale[index] ?? 1) };
            expect(edges(night, now).from).toBeGreaterThanOrEqual(window.top + 24 - 0.01);
          });
      }
  });

  it("never lets a lantern hang over the words", () => {
    for (const window of WINDOWS)
      for (const rtl of [false, true]) {
        const number = nightOf(window, "number", 24, rtl);
        for (const { spot } of number.lights)
          expect(edges(number, spot).from).toBeGreaterThan(number.words.to);
        const medal = nightOf(window, "medal", 0, rtl);
        for (const { spot } of medal.lights) {
          const { left, right, from, to } = edges(medal, spot, SLIM);
          const beside = right < window.width / 2 - 92 || left > window.width / 2 + 92;
          expect(beside || to < medal.words.from || from > medal.words.to).toBe(true);
        }
      }
  });

  it("has as many lanterns as were lit: the first of them is what hangs in the middle, where no number stands", () => {
    const window = WINDOWS[3];
    const many = (middle: Middle, lit: number) => allOf(nightOf(window, middle, lit)).length;
    expect([1, 2, 14, 24, 60].map((lit) => many("lantern", lit))).toEqual([1, 2, 14, 24, 24]);
    expect([0, 5].map((lit) => many("number", lit))).toEqual([0, 5]);
    const night = nightOf(window, "lantern", 5);
    expect(night.lead).toMatchObject({ spot: night.middle, turn: 0 });
    expect(allOf(night).map(({ turn }) => turn)).toEqual([0, 4, 3, 2, 1]);
    expect(many("nothing", 0)).toBe(0);
  });

  it("puts words that stand alone in the middle of the sky", () => {
    const window = WINDOWS[3];
    const night = nightOf(window, "nothing", 0);
    const hills = heightOf(night.stage, night.view, HILLS);
    expect(night.words.from - (window.top + 24)).toBeCloseTo(hills - night.words.to);
  });
});
