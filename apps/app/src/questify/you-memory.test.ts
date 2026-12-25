import { beforeEach, describe, expect, it } from "vitest";
import type { KeyValueStore } from "#src/event/launch.ts";
import { runHook } from "#src/testing/run-hook.ts";
import {
  emptyYou,
  noteFirstMedals,
  noteYou,
  recallYou,
  useYou,
  YOU_KEY,
} from "#src/questify/you-memory.ts";

beforeEach(emptyYou);

function keeps(kept: unknown): KeyValueStore {
  const data = new Map([[YOU_KEY, typeof kept === "string" ? kept : JSON.stringify(kept)]]);
  return {
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => void data.set(key, value),
    removeItem: async (key) => void data.delete(key),
  };
}

describe("what a phone has shown its player about themselves", () => {
  it("knows nothing until it has looked, and then what was kept", async () => {
    const you = await runHook(useYou);
    expect(you.now()).toBeNull();
    const store = keeps({ you: { level: 7, post: 6, medals: { "events-attended": "silver" } } });
    await you.does(() => recallYou(store));
    expect(you.now()).toEqual({ level: 7, post: 6, medals: { "events-attended": "silver" } });
    await you.leaves();
  });

  it("notes one thing without forgetting the others, also before it has looked", async () => {
    const you = await runHook(useYou);
    const store = keeps({ you: { level: 7, medals: { "events-attended": "silver" } } });
    await you.does(() => noteYou(store, { post: 7 }));
    expect(you.now()).toEqual({ level: 7, post: 7, medals: { "events-attended": "silver" } });
    expect(JSON.parse((await store.getItem(YOU_KEY)) ?? "")).toEqual({ you: you.now() });
    await you.leaves();
  });

  it("notes what they held before their first medal, and never over what they have seen", async () => {
    const you = await runHook(useYou);
    const store = keeps({ you: { level: 7 } });
    await you.does(() => noteFirstMedals(store, {}));
    expect(you.now()).toEqual({ level: 7, medals: {} });
    await you.does(() => noteFirstMedals(store, { "events-attended": "gold" }));
    expect(you.now()).toEqual({ level: 7, medals: {} });
    await you.leaves();
  });

  it("starts from nothing where what is kept makes no sense", async () => {
    const you = await runHook(useYou);
    for (const kept of ["{", "[]", { you: { level: 0, post: 1.5, medals: [] } }, { you: 3 }]) {
      emptyYou();
      await you.does(() => recallYou(keeps(kept)));
      expect(you.now()?.level).toBeUndefined();
      expect(you.now()?.post).toBeUndefined();
    }
    emptyYou();
    const store = keeps({ you: { level: "9", medals: { first: "gold", second: "wood" } } });
    await you.does(() => recallYou(store));
    expect(you.now()).toEqual({ medals: { first: "gold" } });
    await you.leaves();
  });
});
