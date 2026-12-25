import { PRESENTED, aRoad, rowOf } from "#src/testing/road.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TrailItem } from "#src/trail/trail-items.ts";
import { buttonOf } from "#src/trail/trail-path.ts";
import { CLEAR, openingOf, placeOf } from "#src/trail/trail-view.ts";
import type { Kindled, Lanterns } from "#src/trail/use-lanterns.ts";

/** The glides that were started, for the test to move along. */
type Glide = Readonly<{ from: number; goes: (part: number) => void; stopped: () => boolean }>;
const scene = vi.hoisted(() => ({ glides: [] as Glide[] }));

vi.mock("react-native", () => {
  type Tell = (now: { value: number }) => void;
  class Value {
    tell: Tell | undefined;
    from: number;
    constructor(from: number) {
      this.from = from;
    }
    addListener(tell: Tell) {
      this.tell = tell;
    }
    removeAllListeners() {
      this.tell = undefined;
    }
  }
  const timing = (value: Value, { toValue }: { toValue: number }) => {
    let then: ((end: { finished: boolean }) => void) | undefined;
    let stopped = false;
    const goes = (part: number) => {
      value.tell?.({ value: value.from + (toValue - value.from) * part });
      if (part === 1) then?.({ finished: true });
    };
    return {
      start: (done: typeof then) => {
        then = done;
        scene.glides.push({ from: value.from, goes, stopped: () => stopped });
      },
      stop: () => {
        stopped = true;
        then?.({ finished: false });
      },
    };
  };
  return { Animated: { Value, timing }, Platform: { OS: "ios" } };
});
vi.mock("#src/motion/timing.ts", () => ({ ease: {} }));

const { useFollow } = await import("#src/trail/use-follow.ts");
const { useRoad } = await import("#src/trail/use-road.ts");

/** The smallest phone, and the line about the connection that takes a part of it. */
const [SMALL, LINE] = [410, 52];
const lantern = (id: string): Kindled => ({ id, clock: {} as Kindled["clock"], walks: true });

type Shown = Lanterns & Readonly<{ items: readonly TrailItem[]; view: number; open: boolean }>;

/** A road on a phone. Its list goes where it is told, and says so only when the test lets it. */
async function phone(first: Partial<Shown> & Pick<Shown, "items">) {
  let shown: Shown = {
    view: SMALL,
    open: false,
    kindled: null,
    waits: false,
    still: false,
    watched: true,
    ...first,
  };
  let y = Number.NaN;
  const list = { scrollToOffset: ({ offset }: { offset: number }) => void (y = offset) };
  const opens = openingOf(shown.items, shown.open, shown.view).y;
  const hook = await runHook(() => {
    const road = useRoad({ view: shown.view, piece: 400, next: null, opens });
    road.list.current = list as unknown as typeof road.list.current;
    useFollow(road, shown);
    return road;
  });
  return {
    y: () => y,
    /** How far the button of a stop stands over the lower edge of the screen. */
    over: (id: string) => {
      const row = rowOf(shown.items, id);
      return y + shown.view - row.top - buttonOf(row);
    },
    shows: async (next: Partial<Shown>) => {
      shown = { ...shown, ...next };
      await hook.draws();
    },
    drags: () =>
      hook.does(() =>
        (hook.now().watches as { onScrollBeginDrag: () => void }).onScrollBeginDrag(),
      ),
    glides: (part: number) =>
      hook.does(() => {
        scene.glides.at(-1)?.goes(part);
        const watches = hook.now().watches as { onScroll: (event: unknown) => void };
        watches.onScroll({ nativeEvent: { contentOffset: { y } } });
      }),
  };
}

beforeEach(() => void (scene.glides.length = 0));

describe("the road under a player's eyes", () => {
  it("keeps Start where it is when a sponsor comes late, or the line about the connection", async () => {
    const page = await phone({ items: aRoad(4) });
    const clear = page.over("b0");
    expect(clear).toBeGreaterThanOrEqual(CLEAR);
    await page.shows({ items: aRoad(4, [], { sponsors: PRESENTED }) });
    expect(page.over("b0")).toBe(clear);
    await page.shows({ view: SMALL - LINE });
    expect(page.over("b0")).toBe(clear);
    await page.shows({ view: SMALL });
    expect(page.over("b0")).toBe(clear);
  });

  it("begins the way on where the finished stop is, though the list has not said yet that it is there", async () => {
    const page = await phone({ items: aRoad(4), watched: false });
    await page.shows({ items: aRoad(5), kindled: lantern("b0") });
    const start = page.y();
    await page.shows({ watched: true });
    expect(scene.glides).toHaveLength(1);
    expect(scene.glides[0]?.from).toBe(start);
    await page.glides(1);
    expect(page.y()).toBe(placeOf(aRoad(5), false, SMALL));
  });

  it("stays where a player has moved it, though the stop that catches light is before their eyes", async () => {
    const page = await phone({ items: aRoad(4) });
    await page.drags();
    const over = page.over("b0");
    await page.shows({ items: aRoad(5), kindled: lantern("b0") });
    expect(scene.glides).toHaveLength(0);
    // Once they have been away it moves for them again.
    await page.shows({ kindled: null, watched: false });
    await page.shows({ items: aRoad(6), kindled: lantern("b1") });
    await page.shows({ watched: true });
    expect(scene.glides).toHaveLength(1);
    expect(over).toBeGreaterThanOrEqual(CLEAR);
  });

  it("comes to rest with Start clear of Scan when the line comes while the light is on its way", async () => {
    const page = await phone({ items: aRoad(4) });
    await page.shows({ items: aRoad(5), kindled: lantern("b0") });
    await page.glides(0.4);
    const under = page.over("b1");
    await page.shows({ view: SMALL - LINE });
    expect(page.over("b1")).toBe(under);
    expect(scene.glides[0]?.stopped()).toBe(false);
    await page.glides(1);
    expect(page.over("b1")).toBeGreaterThanOrEqual(CLEAR);
  });

  it("stands clear of it without motion too, when the line came while a page lay over the road", async () => {
    const page = await phone({ items: aRoad(4), still: true, watched: false });
    await page.shows({ items: aRoad(5), kindled: lantern("b0") });
    await page.shows({ view: SMALL - LINE });
    await page.shows({ watched: true });
    expect(scene.glides).toHaveLength(0);
    expect(page.over("b1")).toBeGreaterThanOrEqual(CLEAR);
  });
});
