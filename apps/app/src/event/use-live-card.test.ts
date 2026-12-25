import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { holdClock, place } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";
import type { NextCard } from "#src/event/live-card.ts";
import { NOTHING_LIVE, type LiveState } from "#src/event/polls.ts";
import { beat } from "#src/motion/timing.ts";

const phone = vi.hoisted(() => ({ kept: new Map<string, string>() }));
vi.mock("#src/api/app-session.ts", () => ({
  api: { session: {} },
  keyValueStore: {
    getItem: async (key: string) => phone.kept.get(key) ?? null,
    setItem: async (key: string, value: string) => void phone.kept.set(key, value),
    removeItem: async (key: string) => void phone.kept.delete(key),
  },
}));
const now = vi.hoisted(() => ({ live: undefined as unknown }));
vi.mock("#src/event/LiveContext.tsx", () => ({ useLive: () => now.live }));

const { sheetOpened } = await import("#src/components/sheet-count.ts");
const { CARDS_KEY, emptyToldCards } = await import("#src/event/told-cards.ts");
const { useLiveCard } = await import("#src/event/use-live-card.ts");

const ENDS = "2026-12-24T20:00:00Z";
const poll = (questId: string): Partial<LiveState> => ({ polls: [{ questId, closesAt: ENDS }] });
const results = (questId: string): Partial<LiveState> => ({ closed: [{ questId }] });
const lives = (live: Partial<LiveState>) => {
  now.live = { ...NOTHING_LIVE, ...live };
};
const remembers = (told: readonly string[]) =>
  phone.kept.set(CARDS_KEY, JSON.stringify({ fair: { told } }));
const remembered = () => JSON.parse(phone.kept.get(CARDS_KEY) ?? "{}") as unknown;

const tabs = (name: string) => ["event", "[eventId]", "(tabs)", name];
const passes = (ms: number) => () => vi.advanceTimersByTimeAsync(ms);
const calmFor = passes(beat.dusk);

async function opens() {
  const came: string[] = [];
  const hear = ({ card }: NextCard) => came.push(card.kind);
  const hook = await runHook(() => useLiveCard("fair", hear));
  return { ...hook, came, kind: () => hook.now().card?.kind ?? null };
}

beforeEach(() => {
  holdClock();
  phone.kept.clear();
  emptyToldCards();
  place.segments = tabs("index");
  lives({});
});
afterEach(() => {
  vi.useRealTimers();
});

describe("what comes by itself over the event's tabs", () => {
  it("comes when the screen has been calm for a moment, and only once", async () => {
    remembers([]);
    lives({ ...poll("sky"), ...results("song") });
    const page = await opens();
    await page.does(passes(beat.dusk - 100));
    expect(page.kind()).toBeNull();
    await page.does(passes(100));
    expect(page.kind()).toBe("poll");
    // Noted while it is still open: whoever closes the app over it is not asked again.
    expect(remembered()).toEqual({ fair: { told: [], seen: ["sky"] } });
    await page.does(page.now().close);
    expect(page.kind()).toBeNull();
    await page.does(calmFor);
    expect(page.kind()).toBe("results");
    await page.does(page.now().close);
    await page.does(calmFor);
    expect(page.kind()).toBeNull();
    expect(page.came).toEqual(["poll", "results"]);
    await page.leaves();
  });

  it("waits for a sheet to go and counts its moment from then", async () => {
    remembers([]);
    lives(poll("sky"));
    const page = await opens();
    const sheet: { close?: () => void } = {};
    await page.does(passes(beat.dusk - 100));
    await page.does(() => {
      sheet.close = sheetOpened();
    });
    await page.does(passes(beat.dusk * 3));
    expect(page.kind()).toBeNull();
    await page.does(() => sheet.close?.());
    await page.does(passes(beat.dusk - 100));
    expect(page.kind()).toBeNull();
    await page.does(passes(100));
    expect(page.kind()).toBe("poll");
    await page.leaves();
  });

  it("never comes over the scanner", async () => {
    remembers([]);
    lives(poll("sky"));
    place.segments = tabs("scan");
    const page = await opens();
    await page.does(passes(beat.dusk * 3));
    expect(page.kind()).toBeNull();
    place.segments = tabs("quests");
    await page.draws();
    await page.does(calmFor);
    expect(page.kind()).toBe("poll");
    await page.leaves();
  });

  it("is nothing that happened before the phone met the event, and all that happens later", async () => {
    lives({ ...poll("sky"), ...results("song") });
    const page = await opens();
    await page.does(passes(beat.dusk * 3));
    expect(page.came).toEqual([]);
    expect(remembered()).toEqual({ fair: { told: ["results:song"], seen: ["sky"] } });
    lives({ ...poll("tune"), ...results("song") });
    await page.draws();
    await page.does(calmFor);
    expect(page.now().card).toEqual({ kind: "poll", questId: "tune" });
    await page.leaves();
  });
});
