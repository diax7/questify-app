import { beforeEach, describe, expect, it } from "vitest";
import type { KeyValueStore } from "#src/event/launch.ts";
import { runHook } from "#src/testing/run-hook.ts";
import {
  TRAILS_KEY,
  emptyTrails,
  litOf,
  newlyLit,
  noteTrail,
  recallTrail,
  sameLit,
  useTrailMemory,
} from "#src/trail/trail-memory.ts";

function memoryStore(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const store: KeyValueStore = {
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => {
      data.set(key, value);
    },
    removeItem: async (key) => {
      data.delete(key);
    },
  };
  return { store, kept: () => JSON.parse(data.get(TRAILS_KEY) ?? "{}") as Record<string, unknown> };
}

const refuses = async () => {
  throw new Error("full");
};

const known = async (eventId: string) => {
  const hook = await runHook(() => useTrailMemory(eventId));
  const memory = hook.now();
  await hook.leaves();
  return memory;
};

beforeEach(() => emptyTrails());

describe("what a phone remembers of a trail", () => {
  it("knows nothing on the first visit, but says so once it has looked", async () => {
    const { store } = memoryStore();
    expect(await known("fair")).toBeNull();
    await recallTrail(store, "fair");
    expect(await known("fair")).toEqual({});
  });

  it("brings back the lit lanterns and the list a player chose, for the event they belong to", async () => {
    const { store } = memoryStore();
    await noteTrail(store, "fair", { lit: ["a", "b"] });
    await noteTrail(store, "fair", { list: true });
    await noteTrail(store, "expo", { lit: ["z"] });
    emptyTrails();
    await recallTrail(store, "fair");
    expect(await known("fair")).toEqual({ lit: ["a", "b"], list: true });
    expect(await known("expo")).toBeNull();
  });

  it("never puts an older note over what the screen already knows", async () => {
    const { store } = memoryStore({ [TRAILS_KEY]: JSON.stringify({ fair: { lit: ["a"] } }) });
    await noteTrail(store, "fair", { lit: ["a", "b"] });
    await recallTrail(store, "fair");
    expect(await known("fair")).toEqual({ lit: ["a", "b"] });
  });

  it("starts anew from anything it cannot read", async () => {
    for (const broken of ["{", "[]", "7", JSON.stringify({ fair: { lit: "a", list: 1 } })]) {
      emptyTrails();
      const { store } = memoryStore({ [TRAILS_KEY]: broken });
      await recallTrail(store, "fair");
      expect(await known("fair")).toEqual({});
    }
    emptyTrails();
    const store: KeyValueStore = { getItem: refuses, setItem: refuses, removeItem: refuses };
    await recallTrail(store, "fair");
    await noteTrail(store, "fair", { lit: ["a"] });
    expect(await known("fair")).toEqual({ lit: ["a"] });
  });

  it("keeps the six events a player opened last", async () => {
    const { store, kept } = memoryStore();
    const events = ["one", "two", "three", "four", "five", "six", "seven"];
    for (const eventId of events) await noteTrail(store, eventId, { lit: [] });
    await noteTrail(store, "two", { lit: ["a"] });
    expect(Object.keys(kept())).toEqual(["three", "four", "five", "six", "seven", "two"]);
  });
});

/** A stage of these quests, each done so many times, that starts again then, or never. */
const stage = (resetsAt: string | null, ...quests: readonly (readonly [string, number])[]) => ({
  resetsAt,
  quests: quests.map(([id, done]) => ({ id, done })),
});

describe("the lanterns that catch light", () => {
  const road = [stage(null, ["a", 1], ["b", 0]), stage(null, ["c", 1], ["d", 2])];

  it("are the quests done since this phone last showed the trail, in its order", () => {
    expect(newlyLit(road, "b", ["a"])).toEqual(["c", "d"]);
    expect(newlyLit(road, "b", ["d", "c", "a"])).toEqual([]);
    expect(newlyLit(road, "b", litOf(road, "b"))).toEqual([]);
  });

  it("are none on the first visit, but for the first lantern of all, earned before the trail was seen", () => {
    expect(newlyLit(road, "b", undefined)).toEqual([]);
    expect(newlyLit([stage(null, ["a", 0], ["b", 1])], "a", undefined)).toEqual(["b"]);
    expect(newlyLit(road, "b", [])).toEqual(["a", "c", "d"]);
  });

  it("are not the one the fennec still stands at with its own light: that one does as the fennec walks on", () => {
    const again = [stage(null, ["a", 1], ["b", 0])];
    expect(newlyLit(again, "a", [])).toEqual([]);
    expect(litOf(again, "a")).toEqual([]);
    expect(newlyLit([stage(null, ["a", 3], ["b", 0])], "b", litOf(again, "a"))).toEqual(["a"]);
  });

  it("can be the same one again tomorrow, in a stage that starts again each day", () => {
    const [tonight, tomorrow] = ["2026-12-24T21:00:00Z", "2026-12-25T21:00:00Z"];
    const today = litOf([stage(tonight, ["a", 1], ["b", 0])], "b");
    expect(newlyLit([stage(tonight, ["a", 1], ["b", 1])], null, today)).toEqual(["b"]);
    // Also when the player has not looked at the trail in between, where it was open again.
    expect(newlyLit([stage(tomorrow, ["a", 1], ["b", 0])], "b", today)).toEqual(["a"]);
    expect(sameLit(litOf([stage(tomorrow, ["a", 0])], "a"), today)).toBe(false);
  });

  it("are compared without regard to their order", () => {
    expect(sameLit(["a", "c", "d"], ["d", "a", "c"])).toBe(true);
    expect(sameLit(["a", "c"], ["a", "c", "d"])).toBe(false);
    expect(sameLit(["a"], ["b"])).toBe(false);
    expect(sameLit([], undefined)).toBe(false);
  });
});
