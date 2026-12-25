import { holdClock } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";
import type { EventRecap } from "@questify/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { beat } from "#src/motion/timing.ts";
import { useSharePicture } from "#src/story/use-share-picture.ts";

const sharer = vi.hoisted(() => ({
  share: vi.fn<() => Promise<string>>(async () => "image"),
  release: vi.fn<() => void>(),
  prepare: vi.fn<() => void>(),
}));
vi.mock("#src/event/recap-share.ts", () => ({ createRecapSharer: () => sharer }));
vi.mock("#src/event/recap-share-native.ts", () => ({
  prepareRecap: sharer.prepare,
  recapShareDeps: {},
  recapWay: () => "save",
}));
vi.mock("#src/event/recap.ts", () => ({ recapShareText: () => "My story" }));
vi.mock("#src/i18n/provider.tsx", () => ({
  useI18n: () => ({ language: "en", t: (key: string) => key }),
}));
vi.mock("#src/theme/theme.tsx", () => {
  const font = { fontFamily: "Any" };
  return { useTheme: () => ({ text: { display: font, label: font, body: font } }) };
});

beforeEach(() => {
  holdClock();
  sharer.share.mockClear();
});
afterEach(() => vi.useRealTimers());

const RECAP = {} as EventRecap;
const PICTURE = { view: { current: null }, parts: [] };

/** The story, which comes to its picture and leaves it again. */
async function story() {
  const now = { ready: false };
  const hook = await runHook(() => useSharePicture(RECAP, PICTURE, now.ready));
  return {
    ...hook,
    shows: async (ready: boolean) => {
      now.ready = ready;
      await hook.draws();
    },
    waits: (ms: number) => hook.does(() => vi.advanceTimersByTimeAsync(ms)),
  };
}

describe("the button under the picture", () => {
  it("does nothing for the second of two quick presses on Continue, which stood there before", async () => {
    const page = await story();
    await page.shows(true);
    await page.does(() => page.now().share());
    await page.waits(beat.turn - 1);
    await page.does(() => page.now().share());
    expect(sharer.share).not.toHaveBeenCalled();
    await page.waits(1);
    await page.does(() => page.now().share());
    expect(sharer.share).toHaveBeenCalledTimes(1);

    // The same each time the picture comes.
    await page.shows(false);
    await page.shows(true);
    await page.does(() => page.now().share());
    expect(sharer.share).toHaveBeenCalledTimes(1);
    await page.leaves();
  });

  it("says when it did not work, and works again with the next press", async () => {
    const page = await story();
    await page.shows(true);
    await page.waits(beat.turn);
    sharer.share.mockRejectedValueOnce(new Error("full"));
    await page.does(() => page.now().share());
    expect(page.now()).toMatchObject({ failed: true, busy: false });
    await page.does(() => page.now().share());
    expect(page.now()).toMatchObject({ failed: false, busy: false });
    await page.leaves();
  });
});
