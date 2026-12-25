import { holdClock, screen } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { momentStarted, sheetOpened } from "#src/components/sheet-count.ts";
import type { Finale } from "#src/event/finale.ts";
import { FINALES_KEY } from "#src/event/finale-memory.ts";
import { useFinale } from "#src/event/use-finale.ts";
import { beat } from "#src/motion/timing.ts";

const phone = vi.hoisted(() => ({ data: new Map<string, string>(), full: false }));
vi.mock("#src/api/app-session.ts", () => ({
  keyValueStore: {
    getItem: async (key: string) => phone.data.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      if (phone.full) throw new Error("full");
      phone.data.set(key, value);
    },
    removeItem: async (key: string) => void phone.data.delete(key),
  },
}));

beforeEach(() => {
  holdClock();
  phone.data.clear();
  phone.full = false;
  screen.shown();
});
afterEach(() => {
  vi.useRealTimers();
});

const WON: Finale = { place: 2 };
const nothing = (): void => undefined;

/** Home of an event, as it reads the winners. */
async function home(finale: Finale | null, eventId = "fair") {
  const now = { finale, eventId };
  const hook = await runHook(() => useFinale(now.eventId, now.finale));
  return {
    ...hook,
    reads: async (next: Finale | null, id = now.eventId) => {
      Object.assign(now, { finale: next, eventId: id });
      await hook.draws();
    },
    waits: (ms: number) => hook.does(() => vi.advanceTimersByTimeAsync(ms)),
  };
}
const kept = () => JSON.parse(phone.data.get(FINALES_KEY) ?? "[]") as unknown;
/** The player was in these events with this phone while they ran. */
const wasIn = (...events: readonly string[]) => phone.data.set(FINALES_KEY, JSON.stringify(events));

describe("useFinale", () => {
  it("shows the winners a moment after Home reads that they are known, and not before", async () => {
    const page = await home(null);
    await page.waits(beat.count * 4);
    expect(page.now().open).toBe(false);
    expect(kept()).toEqual(["fair"]);
    await page.reads(WON);
    expect(page.now().open).toBe(false);
    await page.waits(beat.count);
    expect(page.now().open).toBe(true);
    expect(kept()).toEqual([]);
    await page.leaves();
  });

  it("opens nothing on a phone that meets the event when its winners are known (ADR-877, 4)", async () => {
    const page = await home(WON);
    await page.waits(beat.count * 4);
    await page.reads({ place: 2 });
    await page.waits(beat.count * 4);
    expect(page.now().open).toBe(false);
    await page.leaves();
  });

  it("comes once on this phone, also when it was closed with the app", async () => {
    wasIn("fair");
    const page = await home(WON);
    await page.waits(beat.count);
    await page.does(() => page.now().close());
    expect(page.now().open).toBe(false);
    // Home reads the same again and again.
    await page.reads({ place: 2 });
    await page.waits(beat.count * 4);
    expect(page.now().open).toBe(false);
    await page.leaves();

    const again = await home(WON);
    await again.waits(beat.count * 4);
    expect(again.now().open).toBe(false);
    await again.leaves();
  });

  it("does not come back on a phone that cannot keep it, while the page is open", async () => {
    wasIn("fair");
    phone.full = true;
    const page = await home(WON);
    await page.waits(beat.count);
    expect(page.now().open).toBe(true);
    await page.does(() => page.now().close());
    await page.reads({ place: 2 });
    await page.waits(beat.count * 4);
    expect(page.now().open).toBe(false);
    await page.leaves();
  });

  it("waits for a calm screen: a sheet, a moment on the page, or another screen over Home (ADR-877)", async () => {
    const over = [
      sheetOpened,
      momentStarted,
      () => {
        screen.covered();
        return screen.shown;
      },
    ];
    for (const comes of over) {
      phone.data.clear();
      const page = await home(null);
      let goes = nothing;
      await page.does(() => {
        goes = comes();
      });
      await page.reads(WON);
      await page.waits(beat.count * 4);
      expect(page.now().open).toBe(false);
      expect(kept()).toEqual(["fair"]);
      await page.does(goes);
      await page.waits(beat.count);
      expect(page.now().open).toBe(true);
      await page.leaves();
    }
  });

  it("belongs to its event", async () => {
    wasIn("fair", "expo");
    const page = await home(WON);
    await page.waits(beat.count);
    await page.reads({ place: null }, "expo");
    expect(page.now().open).toBe(false);
    await page.waits(beat.count);
    expect(page.now().open).toBe(true);
    expect(kept()).toEqual([]);
    await page.leaves();
  });
});
