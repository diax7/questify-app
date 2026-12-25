import { beforeEach, describe, expect, it } from "vitest";
import {
  PLACES_KEY,
  emptyShownPlaces,
  notePlace,
  recallPlace,
  usePlaceMemory,
} from "#src/climb/place-memory.ts";
import type { KeyValueStore } from "#src/event/launch.ts";
import { runHook } from "#src/testing/run-hook.ts";

function phone(kept: unknown = {}) {
  const data = new Map([[PLACES_KEY, JSON.stringify(kept)]]);
  const store: KeyValueStore = {
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => void data.set(key, value),
    removeItem: async (key) => void data.delete(key),
  };
  return { store, kept: () => JSON.parse(data.get(PLACES_KEY) ?? "{}") as unknown };
}

const known = async (eventId: string) => {
  const hook = await runHook(() => usePlaceMemory(eventId));
  const memory = hook.now();
  await hook.leaves();
  return memory;
};

beforeEach(() => emptyShownPlaces());

describe("the place this phone last showed its player", () => {
  it("is kept for each event, and for nothing but the player's own number", async () => {
    const { store, kept } = phone();
    await notePlace(store, "fair", { shown: 7 });
    await notePlace(store, "expo", { shown: 2 });
    expect(kept()).toEqual({ fair: { shown: 7 }, expo: { shown: 2 } });
    emptyShownPlaces();
    await recallPlace(store, "fair");
    expect(await known("fair")).toEqual({ shown: 7 });
  });

  it.each([{ shown: "7" }, { shown: 0 }, { shown: 2.5 }, { shown: null }, 7, null])(
    "makes nothing of %j, so nobody comes up from a place that never was",
    async (kept) => {
      await recallPlace(phone({ fair: kept }).store, "fair");
      expect(await known("fair")).toEqual({});
    },
  );

  it("is gone from the screen when the player signs out", async () => {
    const { store } = phone();
    await notePlace(store, "fair", { shown: 7 });
    emptyShownPlaces();
    expect(await known("fair")).toBeNull();
  });
});
