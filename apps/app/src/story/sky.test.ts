import { describe, expect, it } from "vitest";
import type { Size } from "#src/story/finish-view.ts";
import { stageIn, wholeNight } from "#src/story/night-stage.ts";
import {
  ASIDE,
  HILLS,
  SLIM,
  TRAIL_MOST,
  archIn,
  courseTo,
  roomOf,
  spotsAlong,
  trailTo,
  type Hung,
  type Room,
} from "#src/story/sky.ts";

const WINDOWS: readonly Size[] = [
  { width: 320, height: 568 },
  { width: 320, height: 640 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 600, height: 760 },
];
const CLEAR = 24;
/** The night as the winners see it, and a medal in the middle of its sky. */
function skyOf(window: Size): Readonly<{ room: Room; medal: Hung }> {
  const stage = stageIn(window);
  const room = roomOf(stage, wholeNight(stage), CLEAR);
  const x = room.x + room.wide / 2;
  return { room, medal: { x, y: (room.top + room.foot) / 2, size: 130 * room.point } };
}
/** How far from the window's side something is, in points. */
const toSide = ({ x: from, wide, point }: Room, { x, size }: Hung) =>
  (Math.min(x - from, from + wide - x) - (size * SLIM) / 2) / point;

describe("roomOf", () => {
  it("knows how large the painting is drawn, and what of it one sees", () => {
    const { room } = skyOf({ width: 360, height: 640 });
    expect(room).toEqual({ x: 0, wide: 360, top: CLEAR, foot: HILLS, point: 1 });
  });
});

describe("archIn", () => {
  it("hangs its highest lantern right under the top of the room, in the middle, in every window", () => {
    for (const window of WINDOWS) {
      const { room, medal } = skyOf(window);
      const arch = archIn(room, medal);
      const highest = arch[(arch.length - 1) / 2] ?? medal;
      expect(highest.x).toBeCloseTo(medal.x);
      expect(highest.y - highest.size / 2).toBeCloseTo(room.top);
      for (const { y } of arch) expect(y).toBeGreaterThanOrEqual(highest.y - 0.001);
    }
  });

  it("is the same on both sides, keeps clear of the edges, and stands wide around the medal", () => {
    for (const window of WINDOWS) {
      const { room, medal } = skyOf(window);
      const arch = archIn(room, medal);
      const [first = medal, last = medal] = [arch[0], arch.at(-1)];
      expect(medal.x - first.x).toBeCloseTo(last.x - medal.x);
      expect(first.y).toBeGreaterThan(medal.y + medal.size / 2);
      for (const lantern of arch) {
        expect(toSide(room, lantern)).toBeGreaterThan(20);
        const away = Math.hypot(lantern.x - medal.x, lantern.y - medal.y);
        expect(away).toBeGreaterThan(medal.size * 0.6);
      }
    }
  });

  it("leaves air between two of its lanterns", () => {
    for (const window of WINDOWS) {
      const { room, medal } = skyOf(window);
      const arch = archIn(room, medal);
      arch.slice(1).forEach((lantern, index) => {
        const before = arch[index] ?? lantern;
        const apart = Math.hypot(lantern.x - before.x, lantern.y - before.y);
        expect(apart).toBeGreaterThan(lantern.size * 1.05);
      });
    }
  });
});

const trail = (window: Size, count: number, rtl = false) => {
  const { room, medal } = skyOf(window);
  return { room, medal, ...trailTo(room, medal, { count, beside: 80, rtl }) };
};
/** How many lanterns stand on the trail of somebody who lit so many. */
const shownOf = (many: number) => trail({ width: 390, height: 844 }, many).lanterns.length;

describe("trailTo", () => {
  it("has a lantern for each quest, and is full from 24 on", () => {
    expect([0, 1, 7, 24, 130].map(shownOf)).toEqual([0, 1, 7, TRAIL_MOST, TRAIL_MOST]);
  });

  it("begins at the gate, ends beside what the evening came to, and never leaves the window", () => {
    for (const window of WINDOWS)
      for (const rtl of [false, true]) {
        const { room, medal, line, lanterns } = trail(window, 24, rtl);
        expect(line[0]?.y).toBeGreaterThan(HILLS);
        const end = line.at(-1) ?? medal;
        expect(Math.sign(end.x - medal.x)).toBe(rtl ? 1 : -1);
        expect(end.y).toBeCloseTo(medal.y);
        for (const lantern of lanterns) expect(toSide(room, lantern)).toBeGreaterThan(18);
      }
  });

  it("shows the way with sparks, from the gate to the end, also for a single lantern", () => {
    const { sparks, line, room } = trail({ width: 390, height: 844 }, 1);
    expect([sparks[0]?.y, sparks.at(-1)?.y]).toEqual([line[0]?.y, line.at(-1)?.y]);
    expect(sparks.length).toBeGreaterThan(30);
    expect((sparks.at(-1)?.size ?? 9) / room.point).toBeLessThan(4);
  });

  it("comes nearer the higher it is, and no lantern hangs over another, on either way", () => {
    for (const window of WINDOWS)
      for (const course of [undefined, ASIDE]) {
        const { room, medal } = skyOf(window);
        const { lanterns } = trailTo(room, medal, { count: 24, beside: 80, rtl: false }, course);
        const [first = medal, last = medal] = [lanterns[0], lanterns.at(-1)];
        expect(last.size).toBeGreaterThan(first.size);
        lanterns.slice(1).forEach((lantern, index) => {
          const before = lanterns[index] ?? lantern;
          const apart = Math.hypot(lantern.x - before.x, lantern.y - before.y);
          expect(apart).toBeGreaterThanOrEqual(before.size - 0.001);
        });
      }
  });
});

describe("a trail at the side of words", () => {
  it("is the one of a low sky; a high one has room for the way across", () => {
    const { room, medal } = skyOf({ width: 360, height: 640 });
    const course = (y: number) => courseTo(room, { ...medal, y });
    expect(course(HILLS - 200)).toBe(ASIDE);
    expect(course(HILLS - 300).ends).toBe(-ASIDE.ends);
  });

  it("goes up at the side a person reads to, and leaves the middle to them", () => {
    const { room, medal } = skyOf({ width: 360, height: 640 });
    for (const rtl of [false, true]) {
      const { line, lanterns } = trailTo(room, medal, { count: 24, beside: 80, rtl }, ASIDE);
      const side = rtl ? -1 : 1;
      expect(Math.sign((line.at(-1)?.x ?? 0) - medal.x)).toBe(side);
      const beside = lanterns.filter(({ y }) => y > medal.y + medal.size / 2 && y < HILLS - 30);
      expect(beside.length).toBeGreaterThan(5);
      for (const { x } of beside) expect((x - medal.x) * side).toBeGreaterThan(115);
    }
  });
});

describe("spotsAlong", () => {
  it("measures the way along the line, not along its spots", () => {
    const line = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 30 },
    ];
    expect(spotsAlong(line, [0, 0.5, 1, 2])).toEqual([
      { x: 0, y: 0 },
      { x: 10, y: 10 },
      { x: 10, y: 30 },
      { x: 10, y: 30 },
    ]);
  });
});
