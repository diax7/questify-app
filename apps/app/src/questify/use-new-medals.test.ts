import { holdClock, screen } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";
import type { Achievement, AchievementTier } from "@questify/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { beat } from "#src/motion/timing.ts";
import { useNewMedals } from "#src/questify/use-new-medals.ts";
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

const holds = (id: string, tier: AchievementTier | null) => ({ id, tier }) as Achievement;
const kept = () => JSON.parse(phone.data.get(YOU_KEY) ?? "{}").you?.medals;
const waits = () => vi.advanceTimersByTime(beat.count);

/** The page of these achievements, on a phone that remembers this. */
async function page(memory: YouMemory, ...first: readonly Achievement[]) {
  phone.data.set(YOU_KEY, JSON.stringify({ you: memory }));
  const now = { list: first };
  const hook = await runHook(() => useNewMedals(now.list));
  const on = (id: string) => hook.now()(now.list.find((one) => one.id === id)!);
  return {
    ...hook,
    on,
    lands: (id: string) => hook.does(() => on(id).news?.onLand()),
    becomes: async (...next: readonly Achievement[]) => {
      now.list = next;
      await hook.draws();
    },
  };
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

describe("a medal won since its player last looked", () => {
  it("is struck over what was there, and then it is simply there", async () => {
    const medals = await page({ medals: { quests: "bronze" } }, holds("quests", "silver"));
    expect(medals.on("quests")).toEqual({ tier: "bronze" });
    await medals.does(waits);
    expect(medals.on("quests")).toMatchObject({ tier: "bronze", news: { tier: "silver" } });
    await medals.lands("quests");
    expect(medals.on("quests").tier).toBe("silver");
    expect(kept()).toEqual({ quests: "silver" });
    await medals.leaves();
    emptyYou();
    const again = await page({ medals: kept() }, holds("quests", "silver"));
    await again.does(waits);
    expect(again.on("quests")).toEqual({ tier: "silver" });
    await again.leaves();
  });

  it("comes after the one before it has landed, and only the first has a sound", async () => {
    const medals = await page({ medals: {} }, holds("quests", "gold"), holds("friends", "bronze"));
    await medals.does(waits);
    await medals.does(waits);
    expect(medals.on("quests").news?.quiet).toBe(false);
    expect(medals.on("friends")).toEqual({ tier: null });
    await medals.lands("quests");
    await medals.does(waits);
    expect(medals.on("friends")).toMatchObject({ tier: null, news: { quiet: true } });
    await medals.lands("friends");
    expect(kept()).toEqual({ quests: "gold", friends: "bronze" });
    await medals.leaves();
  });

  it("waits until the page is looked at, and may come while it is open", async () => {
    const medals = await page({ medals: {} }, holds("quests", null));
    screen.covered();
    await medals.becomes(holds("quests", "bronze"));
    await medals.does(waits);
    expect(medals.on("quests")).toEqual({ tier: null });
    await medals.does(screen.shown);
    await medals.does(waits);
    expect(medals.on("quests").news?.tier).toBe("bronze");
    await medals.leaves();
  });
});

describe("medals that are no news", () => {
  it("are noted by a phone that meets its player", async () => {
    const medals = await page({}, holds("quests", "gold"), holds("friends", null));
    await medals.does(waits);
    expect(medals.on("quests")).toEqual({ tier: "gold" });
    expect(kept()).toEqual({ quests: "gold" });
    await medals.leaves();
  });

  it("are simply there with Reduce Motion", async () => {
    phone.still = true;
    const medals = await page({ medals: {} }, holds("quests", "bronze"));
    await medals.does(waits);
    expect(medals.on("quests")).toEqual({ tier: "bronze" });
    expect(kept()).toEqual({ quests: "bronze" });
    await medals.leaves();
  });
});
