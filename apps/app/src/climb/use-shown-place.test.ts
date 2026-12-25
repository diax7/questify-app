import { runHook } from "#src/testing/run-hook.ts";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PLACES_KEY, emptyShownPlaces, recallPlace } from "#src/climb/place-memory.ts";
import { useShownPlace } from "#src/climb/use-shown-place.ts";

const phone = vi.hoisted(() => ({
  data: new Map<string, string>(),
  said: vi.fn<(words: string) => void>(),
}));
vi.mock("react-native", () => ({
  AccessibilityInfo: { announceForAccessibility: phone.said },
}));
vi.mock("#src/api/app-session.ts", () => ({
  keyValueStore: {
    getItem: async (key: string) => phone.data.get(key) ?? null,
    setItem: async (key: string, value: string) => void phone.data.set(key, value),
  },
}));
const i18n = { t: (key: string) => key };
vi.mock("#src/i18n/provider.tsx", () => ({ useI18n: () => i18n }));

const { keyValueStore } = await import("#src/api/app-session.ts");
const kept = () => JSON.parse(phone.data.get(PLACES_KEY) ?? "{}") as unknown;

beforeEach(() => {
  phone.data.clear();
  phone.said.mockClear();
  emptyShownPlaces();
});

/** The ranking of the fair, open with this place. */
async function ranking(place: number | undefined) {
  await recallPlace(keyValueStore, "fair");
  const now = { place };
  const hook = await runHook(() => useShownPlace("fair", now.place));
  const moves = async (to: number | undefined) => {
    now.place = to;
    await hook.draws();
  };
  return { ...hook, moves, arrives: () => hook.does(() => hook.now().onArrived()) };
}

describe("the place this phone last showed", () => {
  it("is noted once the player stands on it, and is where they come from the next time", async () => {
    const first = await ranking(12);
    expect(first.now().from).toBeUndefined();
    expect(kept()).toEqual({});
    await first.arrives();
    expect(kept()).toEqual({ fair: { shown: 12 } });
    expect(phone.said).not.toHaveBeenCalled();
    await first.leaves();

    const next = await ranking(7);
    expect(next.now().from).toBe(12);
    // Whoever leaves on the way up comes up from the same place again.
    expect(kept()).toEqual({ fair: { shown: 12 } });
    await next.arrives();
    expect(next.now().from).toBe(12);
    expect(kept()).toEqual({ fair: { shown: 7 } });
    await next.leaves();
  });

  it("follows a place that changes before the player's eyes, and says it aloud", async () => {
    const page = await ranking(7);
    await page.arrives();
    await page.moves(5);
    expect(phone.said).toHaveBeenCalledExactlyOnceWith("board.position: 5");
    expect(kept()).toEqual({ fair: { shown: 5 } });
    await page.leaves();
  });

  it("stays as it was while the player has none, or looks at another list", async () => {
    const page = await ranking(7);
    await page.arrives();
    await page.moves(undefined);
    expect(kept()).toEqual({ fair: { shown: 7 } });
    await page.leaves();
  });
});
