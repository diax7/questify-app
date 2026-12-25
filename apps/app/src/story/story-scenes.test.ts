import { describe, expect, it } from "vitest";
import { UNITS } from "#src/story/finish-view.ts";
import { heightOf, liesAt, nightStage, storyViews } from "#src/story/night-stage.ts";
import type { Scene } from "#src/story/scene.ts";
import { SLIM, type Hung } from "#src/story/sky.ts";
import { storyScenes } from "#src/story/story-scenes.ts";

const WINDOWS = [
  { width: 320, height: 568, top: 0, bottom: 0, words: 46 },
  { width: 320, height: 640, top: 0, bottom: 0, words: 46 },
  // The largest letters a phone may ask for.
  { width: 320, height: 640, top: 0, bottom: 0, words: 56 },
  { width: 375, height: 667, top: 20, bottom: 0, words: 52 },
  { width: 390, height: 844, top: 47, bottom: 34, words: 52 },
  { width: 430, height: 932, top: 59, bottom: 34, words: 63 },
  { width: 820, height: 1180, top: 24, bottom: 20, words: 52 },
] as const;
const [, , , , PHONE] = WINDOWS;
type Window = (typeof WINDOWS)[number];

const TWELFTH = { middle: "number", number: "12" } as const;
const SECOND = { middle: "medal", number: null } as const;
const SOON = { middle: "time", number: null } as const;

function scenesIn(
  { width, height, top, bottom, words }: Window,
  asked: Partial<Parameters<typeof storyScenes>[2]> = {},
) {
  const stage = nightStage({ width, height });
  const { night } = storyViews(stage, [], { top, bottom });
  const usual = { top, words, lit: 14, sealed: true, place: TWELFTH, rtl: false };
  const lies = liesAt(stage, night);
  const point = lies.width / UNITS.width;
  /** Where something of the sky lies in the window. */
  const edges = ({ x, y, size }: Hung, wide = 1) => {
    const [middle, half] = [lies.x + x * point, (size * point) / 2];
    const up = heightOf(stage, night, y);
    return {
      from: up - half,
      to: up + half,
      left: middle - half * wide,
      right: middle + half * wide,
    };
  };
  return { ...storyScenes(stage, night, { ...usual, ...asked }), edges };
}
const spotsOf = (scene: Scene | null) => scene?.lights.map(({ spot }) => spot) ?? [];

describe("the two pages of a story about the sky", () => {
  it("share one trail, which nothing moves on when the seal gives way to the place", () => {
    for (const place of [TWELFTH, SOON]) {
      const { lanterns, place: reached } = scenesIn(PHONE, { place });
      expect(reached?.middle).toEqual(lanterns?.middle);
      expect(reached?.words).toEqual(lanterns?.words);
      expect(spotsOf(reached)).toEqual(spotsOf(lanterns));
      expect(spotsOf(lanterns)).toHaveLength(14);
    }
  });

  it("have the last lantern itself at the end of the trail where the last quest is not known", () => {
    const { lanterns } = scenesIn(PHONE, { sealed: false });
    expect(spotsOf(lanterns)).toHaveLength(13);
    expect(lanterns?.lead?.spot).toEqual(lanterns?.middle);
    expect(scenesIn(PHONE).lanterns?.lead).toBeNull();
  });

  it("build the arch of a medal from the lanterns of the trail, its last one on top; more of them rise from the gate", () => {
    const { lanterns, place } = scenesIn(PHONE, { place: SECOND, lit: 3 });
    const trail = spotsOf(lanterns);
    const arch = place?.lights ?? [];
    const begins = arch.map(({ spot, way }) => [
      spot.x + (way.x[0] ?? 0),
      spot.y + (way.y[0] ?? 0),
    ]);
    const top = (arch.length - 1) / 2;
    const last = trail.at(-1);
    expect(begins[top]?.[0]).toBeCloseTo(last?.x ?? 0);
    expect(begins[top]?.[1]).toBeCloseTo(last?.y ?? 0);
    const own = arch.filter(({ way }) => way.seen[0] === 1);
    expect(own).toHaveLength(3);
    expect(arch.length).toBeGreaterThan(8);
  });

  it("leave a page out that an evening does not have", () => {
    expect(scenesIn(PHONE, { lit: 0 }).lanterns).toBeNull();
    expect(scenesIn(PHONE, { place: null }).place).toBeNull();
  });

  it("have their words under the line at the top, clear of what hangs in the middle, and room for more over the button", () => {
    for (const window of WINDOWS)
      for (const place of [TWELFTH, SECOND, SOON])
        for (const lit of [0, 1, 24]) {
          const { lanterns, place: reached, edges } = scenesIn(window, { place, lit });
          for (const scene of [lanterns, reached]) {
            if (scene === null) continue;
            const { from, to } = edges(scene.middle);
            const { words, under } = scene;
            expect(Math.min(from, words.from)).toBeGreaterThanOrEqual(window.top + 56 + 24 - 0.01);
            expect(words.to <= from || words.from >= to).toBe(true);
            expect(under.from).toBeGreaterThanOrEqual(Math.max(words.to, to));
            const most = window.height - window.bottom - 90;
            expect(under.from + 50, `${window.width}, ${place.middle}, ${lit}`).toBeLessThan(most);
          }
        }
  });

  it("never have a lantern over the words, over what hangs in the middle, or over what stands under it", () => {
    for (const window of WINDOWS)
      for (const rtl of [false, true])
        for (const lit of [1, 2, 5, 9, 14, 24]) {
          const { lanterns, edges } = scenesIn(window, { rtl, lit });
          if (lanterns === null) throw new Error("no page of lanterns");
          const { middle, words, under } = lanterns;
          const hung = edges(middle);
          const frame = Math.min(window.width, 560);
          const side = (window.width - under.wide) / 2;
          for (const spot of spotsOf(lanterns)) {
            const { left, right, from, to } = edges(spot, SLIM);
            const what = `${window.width} × ${window.height}, ${lit}, ${rtl}`;
            expect(from, what).toBeGreaterThan(words.to);
            const beside = right < hung.left || left > hung.right;
            expect(beside || from > hung.to, what).toBe(true);
            const free = right <= side + 1 || left >= window.width - side - 1;
            expect(free || from > under.from + 44 || to < under.from, what).toBe(true);
            expect(left).toBeGreaterThan((window.width - frame) / 2 + 16);
            expect(right).toBeLessThan((window.width + frame) / 2 - 16);
          }
        }
  });
});
