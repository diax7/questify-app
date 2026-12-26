import { beforeEach, describe, expect, it } from "vitest";
import { keptPerEvent } from "#src/event/kept-per-event.ts";
import type { KeyValueStore } from "#src/event/launch.ts";

type Memory = Readonly<{ seen: number; name: string }>;
const memory = keptPerEvent<Memory>("test.memory", (kept) => kept as Partial<Memory>);

const moment = () => new Promise<void>((resolve) => setTimeout(resolve, 1));

/** A phone that takes a moment for every call, as a real one does. */
function slowPhone() {
  const data = new Map<string, string>();
  const store: KeyValueStore = {
    getItem: async (key) => (await moment(), data.get(key) ?? null),
    setItem: async (key, value) => (await moment(), void data.set(key, value)),
    removeItem: async (key) => (await moment(), void data.delete(key)),
  };
  return { store, kept: () => JSON.parse(data.get("test.memory") ?? "{}") as unknown };
}

beforeEach(() => memory.empty());

describe("what a phone keeps of each event", () => {
  it("keeps both of two changes made at once, of one event and of two", async () => {
    const { store, kept } = slowPhone();
    await Promise.all([
      memory.change(store, "fair", { seen: 1 }),
      memory.change(store, "expo", { seen: 2 }),
      memory.change(store, "fair", { name: "Fair" }),
    ]);
    expect(kept()).toEqual({ fair: { seen: 1, name: "Fair" }, expo: { seen: 2 } });
  });

  it("writes nothing more of a player who has signed out", async () => {
    const { store, kept } = slowPhone();
    const written = memory.change(store, "fair", { seen: 1 });
    memory.empty();
    await written;
    expect(kept()).toEqual({});
  });

  it("goes on after a phone that could not write", async () => {
    const { store, kept } = slowPhone();
    const full = { ...store, setItem: async () => Promise.reject(new Error("full")) };
    await memory.change(full, "fair", { seen: 1 });
    await memory.change(store, "expo", { seen: 2 });
    expect(kept()).toEqual({ expo: { seen: 2 } });
  });

  it("keeps the events that changed last", async () => {
    const { store, kept } = slowPhone();
    for (const id of ["a", "b", "c", "d", "e", "f", "g"])
      await memory.change(store, id, { seen: 1 });
    expect(Object.keys(kept() as object)).toEqual(["b", "c", "d", "e", "f", "g"]);
  });
});
