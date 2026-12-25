import { holdClock } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { DEFAULT_COMPOSED_LAYOUT, type ComposedLayout } from "@questify/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useKnownLook } from "#src/climb/use-known-look.ts";

const event = vi.hoisted(() => ({ layout: undefined as unknown }));
vi.mock("#src/event/EventContext.tsx", () => ({ useEvent: () => event }));

/** What the event's settings say once they are read: the same look, but the event's own. */
const OWN: ComposedLayout = { ...DEFAULT_COMPOSED_LAYOUT };

beforeEach(() => {
  holdClock();
  event.layout = DEFAULT_COMPOSED_LAYOUT;
});
afterEach(() => {
  vi.useRealTimers();
});

/** The ranking's page, with or without somebody to show. */
async function page(waits: boolean) {
  const now = { waits };
  const hook = await runHook(() => useKnownLook(now.waits));
  return {
    known: () => hook.now(),
    after: (ms: number) => hook.does(() => vi.advanceTimersByTimeAsync(ms)),
    shows: async () => {
      now.waits = true;
      await hook.draws();
    },
    reads: async (layout: ComposedLayout) => {
      event.layout = layout;
      await hook.draws();
    },
  };
}

describe("useKnownLook", () => {
  it("knows it at once when the event's settings are there already", async () => {
    event.layout = OWN;
    expect((await page(true)).known()).toBe(true);
  });

  it("waits a little for settings that come after the players, and knows the look as they come", async () => {
    const ranking = await page(true);
    await ranking.after(1_400);
    expect(ranking.known()).toBe(false);
    await ranking.reads(OWN);
    expect(ranking.known()).toBe(true);
  });

  it("goes on without settings that do not come, counted from when there is somebody to show", async () => {
    const ranking = await page(false);
    await ranking.after(60_000);
    expect(ranking.known()).toBe(false);
    await ranking.shows();
    await ranking.after(1_400);
    expect(ranking.known()).toBe(false);
    await ranking.after(200);
    expect(ranking.known()).toBe(true);
  });
});
