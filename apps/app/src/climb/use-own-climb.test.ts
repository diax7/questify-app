import { runHook } from "#src/testing/run-hook.ts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stepTime, useOwnClimb } from "#src/climb/use-own-climb.ts";

/** The walks that were started, for the test to end one by one. */
type Walk = { to: number; stopped: boolean; end: () => void };
const scene = vi.hoisted(() => ({ walks: [] as Walk[], still: false as boolean | undefined }));

vi.mock("react-native", () => ({
  Animated: {
    Value: class {
      now: number;
      constructor(now: number) {
        this.now = now;
      }
      setValue(to: number) {
        this.now = to;
      }
    },
    timing: (value: { now: number }, { toValue }: { toValue: number }) => {
      let done: ((result: { finished: boolean }) => void) | undefined;
      const walk: Walk = {
        to: toValue,
        stopped: false,
        end: () => {
          value.now = toValue;
          done?.({ finished: true });
        },
      };
      return {
        start: (then: (result: { finished: boolean }) => void) => {
          done = then;
          scene.walks.push(walk);
        },
        stop: () => {
          walk.stopped = true;
          done?.({ finished: false });
        },
      };
    },
  },
}));
vi.mock("#src/motion/timing.ts", () => ({
  beat: { arrive: 270, breathe: 1500 },
  ease: {},
  nativeDriver: true,
}));
vi.mock("#src/motion/settings.ts", () => ({ useReduceMotion: () => scene.still }));
vi.mock("#src/platform/haptics.ts", () => ({
  impactAsync: async () => undefined,
  ImpactFeedbackStyle: {},
}));
vi.mock("#src/components/sheet-count.ts", () => ({ useMoment: () => undefined }));

const rise = { from: 5, to: 2, places: 3 };
const at = (left: unknown) => (left as { now: number }).now;

async function open(given: typeof rise | null = rise) {
  const page = { watched: true };
  const hook = await runHook(() => useOwnClimb({ rise: given, watched: page.watched, after: 800 }));
  return {
    ...hook,
    looks: async (watched: boolean) => {
      page.watched = watched;
      await hook.draws();
    },
    waits: (ms: number) => hook.does(() => vi.advanceTimersByTimeAsync(ms)),
    ends: () => hook.does(() => scene.walks.at(-1)?.end()),
  };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  scene.walks.length = 0;
  scene.still = false;
});
afterEach(() => vi.useRealTimers());

describe("the player's own way up", () => {
  it("waits until everybody has come in, then goes step by step to the place", async () => {
    const page = await open();
    expect(page.now()).toMatchObject({ toGo: 3, arrived: false });
    await page.waits(799);
    expect(scene.walks).toHaveLength(0);
    await page.waits(1);
    expect(scene.walks.map((walk) => walk.to)).toEqual([2]);
    await page.ends();
    expect(page.now().toGo).toBe(2);
    await page.ends();
    await page.ends();
    expect(page.now()).toMatchObject({ toGo: 0, arrived: true });
    expect(scene.walks.map((walk) => walk.to)).toEqual([2, 1, 0]);
    await page.leaves();
  });

  it("stands there from the start when there is no way to go", async () => {
    const page = await open(null);
    expect(page.now().arrived).toBe(true);
    await page.waits(5000);
    expect(scene.walks).toHaveLength(0);
    await page.leaves();
  });

  it("stops while something lies over the page, and goes on from the step it had reached", async () => {
    const page = await open();
    await page.waits(800);
    await page.ends();
    await page.looks(false);
    expect(scene.walks.at(-1)?.stopped).toBe(true);
    expect(page.now().toGo).toBe(2);
    await page.looks(true);
    expect(scene.walks.at(-1)).toMatchObject({ to: 1, stopped: false });
    await page.leaves();
  });

  it("does not begin while nobody looks", async () => {
    const page = await open();
    await page.looks(false);
    await page.waits(5000);
    expect(scene.walks).toHaveLength(0);
    await page.leaves();
  });

  it("is simply there without motion", async () => {
    scene.still = true;
    const page = await open();
    expect(page.now().arrived).toBe(true);
    expect(at(page.now().left)).toBe(0);
    expect(scene.walks).toHaveLength(0);
    await page.leaves();
  });

  it("never takes longer than a breath, however many steps it has", () => {
    expect(stepTime(1)).toBe(270);
    for (const steps of [2, 5, 7, 10]) expect(stepTime(steps) * steps).toBeLessThanOrEqual(1505);
  });
});
