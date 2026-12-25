import { describe, expect, it } from "vitest";
import {
  LANDING,
  ON_TOP,
  UNDER_LAST,
  climbPlan,
  footOf,
  gatePlan,
  paintingFor,
  riseOf,
  seatOf,
  seatOn,
  standsApart,
  stepAt,
  stepTop,
  stepsDown,
  wordsWidth,
  shiftTo,
} from "#src/climb/climb-plan.ts";

/** The windows people hold, less the page's header and the phone's own edges; the lowest is an iPhone SE of 2016. */
const PHONES = [
  { width: 320, room: 414 },
  { width: 320, room: 506 },
  { width: 375, room: 513 },
  { width: 390, room: 629 },
  { width: 390, room: 710 },
  { width: 430, room: 767 },
  { width: 768, room: 846 },
  { width: 1280, room: 666 },
] as const;

const people = (count: number, own?: number) =>
  Array.from({ length: count }, (_, index) => ({ rank: index + 1, isMe: index + 1 === own }));
/** The first ten, and the player further down. */
const andOwn = (rank: number) => [...people(10), { rank, isMe: true }];

describe("climbPlan", () => {
  /** Without a row of the player's own, with one in the middle, and with one at the end. */
  const plans = PHONES.flatMap((phone) =>
    [true, false].flatMap((podium) =>
      [1, 2, 3, 4, 6, 10, 11].flatMap((rows) =>
        [-1, Math.floor(rows / 2), rows - 1].map((own) => {
          const asked = { ...phone, rows, podium, apart: rows === 11, own };
          return { asked, plan: climbPlan(asked), name: JSON.stringify(asked) };
        }),
      ),
    ),
  );

  it("fits everybody on every phone without scrolling, the player's own row included (FR-603), and leaves air under the last", () => {
    for (const { asked, plan, name } of plans) {
      const end = plan.steps === 0 ? plan.line : footOf(plan, plan.steps - 1);
      expect(plan.steps, name).toBe(Math.max(0, asked.rows - (plan.onTop ? ON_TOP : 0)));
      expect(asked.room - end, name).toBeGreaterThanOrEqual(UNDER_LAST);
    }
  });

  it("gives the player's own step room for two lines, and takes it from the gate, not from the others", () => {
    for (const { asked, plan, name } of plans) {
      const at = asked.own - (plan.onTop ? ON_TOP : 0);
      expect(plan.own?.at ?? -1, name).toBe(Math.max(-1, at));
      if (plan.own === null) continue;
      // In the lowest windows the gate has nothing more to give.
      const given = plan.line === (plan.onTop ? 132 : 0);
      expect(given || seatOn(plan, at) >= 50, name).toBe(true);
      expect(seatOn(plan, at + 1), name).toBe(seatOf(plan));
      expect(plan.step, name).toBe(climbPlan({ ...asked, own: -1 }).step);
    }
  });

  it("keeps every step high enough to read, and the first three high enough for their faces", () => {
    for (const { plan, name } of plans) {
      expect(seatOf(plan), name).toBeGreaterThanOrEqual(34);
      expect(plan.step, name).toBeLessThanOrEqual(54);
      if (plan.onTop) expect(plan.line, name).toBeGreaterThanOrEqual(132);
    }
  });

  it("lets the stairs come nearer: no step is lower than the one above it, and each shows its tread", () => {
    for (const { plan, name } of plans) {
      const steps = stepsDown(plan, 900);
      const same = ({ height }: { height: number }, index: number) =>
        height - (plan.own?.at === index ? plan.own.higher : 0);
      for (const [index, step] of steps.entries()) {
        const { height, tread } = step;
        const above = steps[index - 1];
        // Whole points: one of them may be lost to rounding.
        if (above !== undefined)
          expect(same(step, index), name).toBeGreaterThanOrEqual(same(above, index - 1) - 1);
        expect(tread, name).toBeGreaterThan(3);
        expect(tread, name).toBeLessThan(height / 2);
      }
    }
  });

  it("joins the steps without a gap", () => {
    for (const { plan, name } of plans) {
      for (let index = 0; index < 14; index++) {
        const { top, height } = stepAt(plan, index);
        const gap = index + 1 === plan.landingBefore ? LANDING : 0;
        expect(top + height + gap, name).toBe(stepTop(plan, index + 1));
      }
    }
  });

  it("puts the first three before the gate only where the event asks for it", () => {
    expect(
      climbPlan({ width: 390, room: 710, rows: 10, podium: false, apart: false, own: -1 }).onTop,
    ).toBe(false);
    expect(
      climbPlan({ width: 390, room: 710, rows: 10, podium: true, apart: false, own: -1 }).onTop,
    ).toBe(true);
  });

  it("puts everybody on a step where the first three would leave the others too little", () => {
    const low = { width: 320, room: 414, podium: true } as const;
    expect(climbPlan({ ...low, rows: 11, apart: true, own: -1 }).onTop).toBe(false);
    expect(climbPlan({ ...low, rows: 10, apart: false, own: -1 }).onTop).toBe(true);
  });

  it("leaves no podium standing in a ranking nobody is in", () => {
    expect(
      climbPlan({ width: 390, room: 710, rows: 0, podium: true, apart: false, own: -1 }).onTop,
    ).toBe(false);
  });

  it("puts the landing before the player's own step, and nowhere without one", () => {
    const wide = { width: 390, room: 710, rows: 11 } as const;
    for (const podium of [true, false]) {
      const plan = climbPlan({ ...wide, podium, apart: true, own: -1 });
      const last = plan.steps - 1;
      const before = stepAt(plan, last - 1);
      expect(plan.landingBefore).toBe(last);
      expect(stepTop(plan, last) - before.top - before.height).toBe(LANDING);
      expect(climbPlan({ ...wide, podium, apart: false, own: -1 }).landingBefore).toBeNull();
    }
  });

  it("ends the stairs one step after the last place there is, and lets the gate grow first", () => {
    const tablet = { width: 820, room: 1060, podium: true, own: -1 } as const;
    const ten = climbPlan({ ...tablet, rows: 10, apart: false });
    expect(stepsDown(ten, 1080)).toHaveLength(8);
    expect(ten.line).toBeGreaterThan(climbPlan({ ...tablet, rows: 4, apart: false }).line);
    expect(stepsDown(climbPlan({ ...tablet, rows: 4, apart: false }), 1080)).toHaveLength(8);
    const all = climbPlan({ ...tablet, podium: false, rows: 11, apart: true });
    expect(stepsDown(all, 1400)).toHaveLength(12);
  });

  it("draws steps down to the lower edge, with people on them or not", () => {
    const plan = climbPlan({
      width: 390,
      room: 710,
      rows: 4,
      podium: true,
      apart: false,
      own: -1,
    });
    const last = stepsDown(plan, 744).at(-1) ?? { top: 0, height: 0 };
    expect(last.top).toBeLessThan(744);
    expect(last.top + last.height).toBeGreaterThanOrEqual(744);
  });
});

describe("standsApart", () => {
  it("is so only where places the list does not show lie above the player", () => {
    expect(standsApart(andOwn(37))).toBe(true);
    expect(standsApart(andOwn(11))).toBe(false);
    expect(standsApart(people(10, 10))).toBe(false);
    expect(standsApart(people(1, 1))).toBe(false);
    expect(standsApart([])).toBe(false);
  });
});

describe("shiftTo", () => {
  it("moves nothing while the gate stands where it stood", () => {
    const place = paintingFor(390, 500, 250);
    expect(shiftTo(place, place)).toEqual({ scale: 1, y: 0 });
  });

  it("brings both edges of the picture to where they lie in the other place", () => {
    const [base, place] = [paintingFor(390, 500, 250), paintingFor(390, 420, 160)];
    const { scale, y } = shiftTo(base, place);
    // Measured upwards from the lower edge of the page, as `bottom` is.
    const middle = base.bottom + base.height / 2 - y;
    expect(middle - (base.height * scale) / 2).toBeCloseTo(place.bottom);
    expect(middle + (base.height * scale) / 2).toBeCloseTo(place.bottom + place.height);
  });
});

describe("paintingFor", () => {
  it("covers the page from side to side in every window, with the gate in the middle", () => {
    for (const { width, room } of PHONES) {
      for (const line of [0, 60, 200, 290]) {
        const { x, width: wide, height } = paintingFor(width, room - line, line);
        expect(x).toBeLessThanOrEqual(0);
        expect(x + wide).toBeGreaterThanOrEqual(width);
        expect(Math.abs(x + wide / 2 - width / 2)).toBeLessThanOrEqual(0.5);
        expect(wide).toBe(height * 2);
      }
    }
  });

  it("ends the terrace where the stairs begin", () => {
    const { bottom, height } = paintingFor(390, 420, 290);
    expect(bottom + height * (1 - 0.782)).toBeCloseTo(420, 0);
  });

  it("never lets the gate grow wider than a phone", () => {
    const { height } = paintingFor(390, 100, 900);
    expect(height * 0.552).toBeLessThanOrEqual(390);
  });
});

describe("gatePlan", () => {
  it("leaves the words under the gate at least half of the room", () => {
    for (const { width, room } of PHONES) {
      const { line } = gatePlan(room, width);
      expect(line).toBeGreaterThanOrEqual(132);
      expect(room - line).toBeGreaterThanOrEqual(room / 2);
    }
  });
});

describe("riseOf", () => {
  it("shows no way up on the first visit, when nothing changed, and never a way down", () => {
    expect(riseOf(undefined, people(10, 4), false)).toBeNull();
    expect(riseOf(4, people(10, 4), false)).toBeNull();
    expect(riseOf(2, people(10, 4), false)).toBeNull();
  });

  it("shows none for a player without a row", () => {
    expect(riseOf(9, people(10), false)).toBeNull();
  });

  it("goes from the step the player stood on to the one they stand on now", () => {
    expect(riseOf(9, people(10, 6), false)).toEqual({ from: 8, to: 5, places: 3 });
    expect(riseOf(9, people(10, 6), true)).toEqual({ from: 5, to: 2, places: 3 });
  });

  it("starts somebody who came from far below one step under the last", () => {
    expect(riseOf(64, people(10, 8), false)).toEqual({ from: 10, to: 7, places: 56 });
    expect(riseOf(64, andOwn(37), false)).toEqual({ from: 11, to: 10, places: 27 });
  });

  it("walks nobody who stands before the gate now, but still knows how many places it was", () => {
    const { from, to, places } = riseOf(8, people(10, 2), true) ?? { from: 0, to: 1, places: 0 };
    expect(from).toBe(to);
    expect(places).toBe(6);
  });
});

describe("wordsWidth", () => {
  it("stays inside a phone and keeps together on a tablet", () => {
    expect(wordsWidth(320)).toBe(300);
    expect(wordsWidth(390)).toBe(362);
    expect(wordsWidth(1024)).toBe(560);
  });
});
