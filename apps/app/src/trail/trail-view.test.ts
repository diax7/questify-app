import { describe, expect, it } from "vitest";
import { PRESENTED, VIEW, aRoad as road, rowOf } from "#src/testing/road.ts";
import type { TrailItem } from "#src/trail/trail-items.ts";
import { SPANS } from "#src/trail/trail-moment.ts";
import { buttonOf, centreOf } from "#src/trail/trail-path.ts";
import {
  CLEAR,
  awayOf,
  endOf,
  leaveOf,
  openingOf,
  placeOf,
  shiftOf,
  startOf,
  type Return,
} from "#src/trail/trail-view.ts";

const discOf = (items: readonly TrailItem[], id: string) => {
  const row = rowOf(items, id);
  return row.top + centreOf(row);
};

/** How far the button of a stop stands over the lower edge of the screen. */
const over = (items: readonly TrailItem[], id: string, y: number, view: number) =>
  y + view - rowOf(items, id).top - buttonOf(rowOf(items, id));

/** The row at the top of the screen when the road opens. */
const at = (items: readonly TrailItem[], open = false, view = VIEW) => {
  const { row, y } = openingOf(items, open, view);
  return { id: items[row]?.id, y };
};

describe("where the road opens", () => {
  it("is the stop before the next one, or the end of the road at the open gate", () => {
    expect(at(road(5))).toEqual({ id: "b0", y: rowOf(road(5), "b0").top });
    const all = road(12);
    expect(at(all, true)).toEqual({ id: "c1", y: endOf(all) - VIEW });
  });

  it("is the next stop itself on a screen too low for both, so its button is in sight", () => {
    expect(at(road(5), false, 410)).toEqual({ id: "b0", y: rowOf(road(5), "b0").top });
    // With a little of the sand above it, so its card does not stand against the edge.
    expect(at(road(5), false, 340).y).toBe(rowOf(road(5), "b1").top - 10);
  });

  it("shows the finished stop too when only a sign stands before the next one", () => {
    expect(at(road(4), false, 410).id).toBe("b");
    expect(at(road(4), false, 610).id).toBe("a3");
  });

  it("is the first stop still to come when none can be played", () => {
    const waiting = road(5).map((item) =>
      item.kind === "stop" ? { ...item, row: { ...item.row, next: false } } : item,
    );
    expect(at(waiting).id).toBe("b0");
  });

  it("is its beginning when all of it is on the screen", () => {
    const items = road(5);
    expect(at(items, false, endOf(items))).toEqual({ id: "a", y: 0 });
    expect(at(road(0))).toEqual({ id: "a", y: 0 });
  });
});

describe("the way back to the next stop", () => {
  const next = { top: 1000, height: 200 };

  it("shows once the middle of the stop has left the screen, and on which side", () => {
    expect([500, 1099, 1101].map((y) => awayOf(next, y, VIEW))).toEqual([null, null, "up"]);
    expect([500, 499].map((y) => awayOf(next, y, VIEW))).toEqual([null, "down"]);
  });

  it("is not there without a next stop", () => {
    expect(awayOf(null, 0, VIEW)).toBeNull();
  });
});

describe("the place the view belongs to", () => {
  it("has the next stop near the middle of the screen, and a whole row at the top of it", () => {
    const items = road(5);
    const { top, height } = rowOf(items, "b1");
    for (const view of [410, 610, 900]) {
      const place = placeOf(items, false, view) ?? Number.NaN;
      expect(items.map(({ row }) => row.top)).toContain(place);
      expect(Math.abs(place - top - (height - view) / 2)).toBeLessThanOrEqual(68);
    }
  });

  it("never leaves the road, at its start or at its end", () => {
    expect(placeOf(road(0), false, VIEW)).toBe(0);
    const items = road(11);
    const tall = 900;
    expect(placeOf(items, false, tall)).toBe(endOf(items) - tall);
  });

  it("is the gate once every quest is done, and nowhere while the rest is locked", () => {
    const items = road(12);
    expect(placeOf(items, true, VIEW)).toBe(endOf(items) - VIEW);
    expect(placeOf(items, false, VIEW)).toBeNull();
  });
});

describe("the button of the next stop", () => {
  // From an old phone in a browser with its bars to a tablet, with small and with the largest words.
  const screens = [300, 340, 410, 560, 610, 900].flatMap((view) =>
    [1, 1.2, 1.4].map((words) => ({ view, words })),
  );

  it.each(screens)("stands clear of Scan in $view with words of $words", ({ view, words }) => {
    for (let done = 0; done <= 12; done += 1) {
      const open = done === 12;
      const items = road(done, [], { words, view });
      const goal = rowOf(items, open ? "end" : `${"abc"[Math.floor(done / 4)]}${done % 4}`);
      const bottom = goal.top + buttonOf(goal);
      for (const y of [openingOf(items, open, view).y, placeOf(items, open, view) ?? 0])
        expect(bottom - y).toBeLessThanOrEqual(view - CLEAR);
    }
  });
});

describe("a road that changes while a player looks at it", () => {
  const SMALL = 410;
  const LINE = 52;

  it.each([SMALL, VIEW])("keeps Start where it is when a banner comes late, in %s", (view) => {
    for (let done = 0; done < 12; done += 1) {
      const id = `${"abc"[Math.floor(done / 4)]}${done % 4}`;
      const [bare, named] = [road(done), road(done, [], { sponsors: PRESENTED })];
      const y = openingOf(bare, false, view).y;
      const then = y + shiftOf({ items: bare, view }, { items: named, view }, y);
      expect(over(named, id, then, view)).toBe(over(bare, id, y, view));
      expect(over(named, id, then, view)).toBeGreaterThanOrEqual(CLEAR);
    }
  });

  it("keeps it over the lower edge when a line over the road takes some of its height, and gives it back", () => {
    const items = road(5);
    const [all, less] = [
      { items, view: SMALL },
      { items, view: SMALL - LINE },
    ];
    const y = openingOf(items, false, SMALL).y;
    expect(shiftOf(all, less, y)).toBe(LINE);
    expect(shiftOf(less, all, y + LINE)).toBe(-LINE);
  });

  it("goes no further than to its start and its end", () => {
    const items = road(0);
    expect(shiftOf({ items, view: SMALL - LINE }, { items, view: SMALL }, 20)).toBe(-20);
    const end = endOf(items) - VIEW;
    expect(shiftOf({ items, view: VIEW + LINE }, { items, view: VIEW }, end)).toBe(0);
  });

  it("keeps the row at the top of the screen when the next stop is not in sight", () => {
    const [bare, named] = [road(0), road(0, [], { sponsors: PRESENTED })];
    const y = rowOf(bare, "b1").top + 20;
    const by = shiftOf({ items: bare, view: VIEW }, { items: named, view: VIEW }, y);
    expect(by).toBeGreaterThan(0);
    expect(rowOf(named, "b1").top - (y + by)).toBe(rowOf(bare, "b1").top - y);
  });

  it("keeps it too when a stage above is put away under its sign, or opened", () => {
    const [open, folded] = [
      { items: road(5), view: VIEW },
      { items: road(5, ["a"]), view: VIEW },
    ];
    const y = rowOf(open.items, "b1").top + 20;
    const by = shiftOf(open, folded, y);
    expect(by).toBeLessThan(0);
    expect(rowOf(folded.items, "b1").top - (y + by)).toBe(rowOf(open.items, "b1").top - y);
    expect(shiftOf(folded, open, y + by)).toBe(-by);
  });

  it("leaves a sign under the finger that opens it, though the next stop goes down", () => {
    const [folded, open] = [road(5, ["a"]), road(5)].map((items) => ({ items, view: VIEW }));
    if (folded === undefined || open === undefined) throw new Error("no road");
    expect(over(folded.items, "b1", 0, VIEW)).toBeGreaterThan(0);
    expect(shiftOf(folded, open, 0)).toBe(0);
  });

  it("stays where it is when only what is below has changed, or when its first row is gone", () => {
    const [open, below, gone] = [road(5), road(5, ["c"]), road(5, ["b"])];
    const y = rowOf(open, "b1").top;
    for (const items of [below, gone])
      expect(shiftOf({ items: open, view: VIEW }, { items, view: VIEW }, y)).toBe(0);
  });
});

describe("a player who comes back from a finished quest", () => {
  // b0 has just been finished, so b1 is the next stop and the rows between have changed their size.
  const [before, items] = [road(4), road(5)];
  const back: Return = {
    id: "b0",
    before,
    items,
    open: false,
    view: VIEW,
    y: 0,
    watched: false,
    touched: false,
    still: false,
  };

  it("finds it where they left it", () => {
    const y = discOf(before, "b0") - 270;
    expect(discOf(items, "b0") - (startOf({ ...back, y }) ?? Number.NaN)).toBe(270);
  });

  it("finds it higher up when the button of the next stop would not be in sight", () => {
    const y = discOf(before, "b0") - 420;
    const start = startOf({ ...back, y }) ?? Number.NaN;
    expect(discOf(items, "b0") - start).toBeLessThan(420);
    expect(rowOf(items, "b1").top + buttonOf(rowOf(items, "b1")) - start).toBe(VIEW - CLEAR);
    // Nothing has to be in sight below it when the next stop is somewhere else.
    const elsewhere = { ...back, before: road(2), items: road(2), id: "b0" };
    const left = { ...elsewhere, y: discOf(road(2), "b0") - 420 };
    expect(startOf(left)).toBe(left.y);
  });

  it("has the button of the next stop clear of Scan from the start, on the smallest phone too", () => {
    const small = {
      view: 410,
      before: road(4, [], { view: 410 }),
      items: road(5, [], { view: 410 }),
    };
    const start = startOf({ ...back, ...small, y: discOf(small.before, "b0") - 303 }) ?? 0;
    const next = rowOf(small.items, "b1");
    expect(next.top + buttonOf(next) - start).toBeLessThanOrEqual(410 - CLEAR);
  });

  it("finds it in the upper part of the screen when it was not there before", () => {
    const start = startOf(back) ?? Number.NaN;
    expect(discOf(items, "b0") - start).toBeCloseTo(VIEW * 0.25);
    expect(discOf(items, "b1") - start).toBeLessThan(VIEW);
  });

  it("sees it stay where it was when the road was already before their eyes", () => {
    const y = discOf(before, "b0") - 420;
    const start = startOf({ ...back, watched: true, y }) ?? Number.NaN;
    expect(discOf(items, "b0") - start).toBe(420);
    expect(startOf({ ...back, watched: true, touched: true, y })).toBe(start);
  });

  it("keeps the part of the road they have gone to themselves", () => {
    expect(startOf({ ...back, watched: true, touched: true, y: 0 })).toBeNull();
    expect(startOf({ ...back, watched: true, touched: false, y: 0 })).not.toBeNull();
  });

  it("stands at the next stop at once without motion, unless they look at the finished one", () => {
    const place = placeOf(items, false, VIEW);
    expect(startOf({ ...back, still: true })).toBe(place);
    const y = discOf(before, "b0") - 300;
    expect(startOf({ ...back, still: true, watched: true, y })).toBeNull();
  });

  it("stays when the finished stop is put away under its sign", () => {
    expect(startOf({ ...back, items: road(5, ["b"]) })).toBeNull();
  });
});

describe("how the view goes on from there", () => {
  const { delay, duration } = leaveOf(road(5), "b0", false);

  it("goes with the light to the next stop, also past a sign, and to the open gate", () => {
    expect(delay).toBe(SPANS.road[0]);
    expect(leaveOf(road(8), "b3", false)).toEqual({ delay, duration });
    expect(leaveOf(road(12), "c3", true)).toEqual({ delay, duration });
  });

  it("rests before the light is there, so nothing moves under a thumb once the stop wakes", () => {
    expect(delay + duration).toBeLessThan(SPANS.next[0]);
  });

  it("first sees the lamp burn when the next stop is somewhere else on the road", () => {
    expect(leaveOf(road(2), "b0", false).delay).toBe(SPANS.lamp[1]);
    expect(leaveOf(road(2), "c3", false).delay).toBe(SPANS.lamp[1]);
  });
});
