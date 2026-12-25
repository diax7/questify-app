import { holdClock, screen } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { createElement as h } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InFront, sheetOpened } from "#src/components/sheet-count.ts";
import { beat } from "#src/motion/timing.ts";
import { litFirst, useLitRoad } from "#src/questify/use-lit-road.ts";
import { emptyYou, YOU_KEY, type YouMemory } from "#src/questify/you-memory.ts";

const phone = vi.hoisted(() => ({ data: new Map<string, string>(), still: false }));
vi.mock("#src/api/app-session.ts", () => ({
  keyValueStore: {
    getItem: async (key: string) => phone.data.get(key) ?? null,
    setItem: async (key: string, value: string) => void phone.data.set(key, value),
    removeItem: async (key: string) => void phone.data.delete(key),
  },
}));
vi.mock("#src/motion/settings.ts", () => ({ useReduceMotion: () => phone.still }));
vi.mock("#src/platform/sound.ts", () => ({ sounds: { cue: vi.fn() } }));
vi.mock("#src/platform/haptics.ts", () => ({
  impactAsync: vi.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: "light" },
}));

const kept = () => JSON.parse(phone.data.get(YOU_KEY) ?? "{}").you?.post;
const lamp = () => vi.advanceTimersByTime(beat.count);

/** The road of a player at this level, on a phone that remembers this. */
async function road(level: number, memory: YouMemory) {
  phone.data.set(YOU_KEY, JSON.stringify({ you: memory }));
  return runHook(() => useLitRoad(level));
}

beforeEach(() => {
  holdClock();
  emptyYou();
  phone.data.clear();
  phone.still = false;
  screen.shown();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("how far the road is lit when it is first seen", () => {
  it("is as it was, or as it is for a phone that meets its player; three lamps at most catch light", () => {
    expect(litFirst(12, undefined)).toBe(12);
    expect(litFirst(12, 11)).toBe(11);
    expect(litFirst(12, 4)).toBe(9);
    expect(litFirst(2, 0)).toBe(1);
    expect(litFirst(5, 9)).toBe(5);
  });
});

describe("the lamps of posts reached since the road was last seen", () => {
  it("catch light one after the other, and never again", async () => {
    const lit = await road(12, { level: 12, post: 10 });
    expect(lit.now()).toBe(10);
    await lit.does(lamp);
    expect(lit.now()).toBe(11);
    expect(kept()).toBe(10);
    await lit.does(lamp);
    expect(lit.now()).toBe(12);
    expect(kept()).toBe(12);
    await lit.leaves();
  });

  it("wait for the celebration of the level, for a sheet and for the player to look", async () => {
    const early = await road(12, { level: 11, post: 11 });
    await early.does(lamp);
    expect(early.now()).toBe(11);
    await early.leaves();
    emptyYou();
    const lit = await road(12, { level: 12, post: 11 });
    const closed = sheetOpened();
    await lit.draws();
    await lit.does(lamp);
    expect(lit.now()).toBe(11);
    await lit.does(() => [closed(), screen.covered()]);
    await lit.does(lamp);
    expect(lit.now()).toBe(11);
    await lit.does(screen.shown);
    await lit.does(lamp);
    expect(lit.now()).toBe(12);
    await lit.leaves();
  });

  it("are three at most on a road that stays open as well", async () => {
    const now = { level: 5 };
    phone.data.set(YOU_KEY, JSON.stringify({ you: { level: 5, post: 5 } }));
    const lit = await runHook(() => useLitRoad(now.level));
    expect(lit.now()).toBe(5);
    phone.data.set(YOU_KEY, JSON.stringify({ you: { level: 20, post: 5 } }));
    now.level = 20;
    await lit.draws();
    expect(lit.now()).toBe(17);
    await lit.leaves();
  });

  it("wait for their half of the page", async () => {
    phone.data.set(YOU_KEY, JSON.stringify({ you: { level: 12, post: 11 } }));
    const seen: { lit: number | null } = { lit: null };
    const Road = () => {
      seen.lit = useLitRoad(12);
      return null;
    };
    const half = { shows: false };
    const page = await runHook(
      () => half.shows,
      (value) => h(InFront.Provider, { value }, h(Road)),
    );
    await page.does(lamp);
    expect(seen.lit).toBe(11);
    half.shows = true;
    await page.draws();
    await page.does(lamp);
    expect(seen.lit).toBe(12);
    await page.leaves();
  });

  it("simply burn with Reduce Motion", async () => {
    phone.still = true;
    const lit = await road(12, { level: 12, post: 10 });
    expect(lit.now()).toBe(12);
    expect(kept()).toBe(12);
    await lit.leaves();
  });
});
