import { describe, expect, it } from "vitest";
import { FINALES_KEY, awaitFinale, finaleAhead, noteFinale } from "#src/event/finale-memory.ts";
import type { KeyValueStore } from "#src/event/launch.ts";

function phone(kept: string | null = null) {
  const data = new Map(kept === null ? [] : [[FINALES_KEY, kept]]);
  const store: KeyValueStore = {
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => void data.set(key, value),
    removeItem: async (key) => void data.delete(key),
  };
  return { store, kept: () => JSON.parse(data.get(FINALES_KEY) ?? "null") as unknown };
}

describe("the events whose winners will be news on this phone", () => {
  it("are kept once each, until their winners have been shown", async () => {
    const { store, kept } = phone();
    expect(await finaleAhead(store, "fair")).toBe(false);
    await awaitFinale(store, "fair");
    await awaitFinale(store, "expo");
    await awaitFinale(store, "fair");
    expect(kept()).toEqual(["fair", "expo"]);
    expect(await finaleAhead(store, "fair")).toBe(true);
    await noteFinale(store, "fair");
    expect(kept()).toEqual(["expo"]);
    expect(await finaleAhead(store, "fair")).toBe(false);
  });

  it.each(["{", "7", "null", '{"fair":true}'])("are none when the phone holds %s", async (kept) => {
    expect(await finaleAhead(phone(kept).store, "fair")).toBe(false);
  });

  it("are none on a phone that cannot read or write", async () => {
    const broken: KeyValueStore = {
      getItem: () => Promise.reject(new Error("locked")),
      setItem: () => Promise.reject(new Error("full")),
      removeItem: () => Promise.reject(new Error("locked")),
    };
    expect(await finaleAhead(broken, "fair")).toBe(false);
    await expect(awaitFinale(broken, "fair")).resolves.toBeUndefined();
    await expect(noteFinale(broken, "fair")).resolves.toBeUndefined();
  });
});
