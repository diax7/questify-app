import { beforeEach, describe, expect, it } from "vitest";
import type { KeyValueStore } from "#src/event/launch.ts";
import {
  CARDS_KEY,
  emptyToldCards,
  noteSeenPolls,
  noteTold,
  recallToldCards,
  useToldCards,
} from "#src/event/told-cards.ts";
import { runHook } from "#src/testing/run-hook.ts";

function phone(kept?: string) {
  const data = new Map(kept === undefined ? [] : [[CARDS_KEY, kept]]);
  const store: KeyValueStore = {
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => {
      data.set(key, value);
    },
    removeItem: async (key) => {
      data.delete(key);
    },
  };
  return { store, kept: () => JSON.parse(data.get(CARDS_KEY) ?? "{}") as unknown };
}

const known = async (eventId: string) => {
  const hook = await runHook(() => useToldCards(eventId));
  const memory = hook.now();
  await hook.leaves();
  return memory;
};

beforeEach(() => emptyToldCards());

describe("the cards a phone has told", () => {
  it("are unknown until it has looked, and nothing on the first visit", async () => {
    const { store } = phone();
    expect(await known("fair")).toBeNull();
    await recallToldCards(store, "fair");
    expect(await known("fair")).toEqual({});
  });

  it("stay told after the app was closed, for the event they belong to", async () => {
    const { store, kept } = phone();
    await noteTold(store, "fair", ["flash:1", "boost:2"]);
    await noteTold(store, "fair", ["boost:2", "results:3"]);
    await noteSeenPolls(store, "fair", ["poll"]);
    await noteTold(store, "expo", []);
    const fair = { told: ["flash:1", "boost:2", "results:3"], seen: ["poll"] };
    expect(kept()).toEqual({ fair, expo: { told: [] } });
    emptyToldCards();
    await recallToldCards(store, "fair");
    expect(await known("fair")).toEqual(fair);
  });

  it("are added to what the phone kept, also when it had not looked yet", async () => {
    const { store, kept } = phone(JSON.stringify({ fair: { told: ["flash:1"], seen: ["old"] } }));
    await noteSeenPolls(store, "fair", ["new", "newer"]);
    expect(kept()).toEqual({ fair: { told: ["flash:1"], seen: ["old", "new", "newer"] } });
  });

  it("do not count as noted because a poll was seen first", async () => {
    const { store } = phone();
    await noteSeenPolls(store, "fair", ["poll"]);
    expect(await known("fair")).toEqual({ seen: ["poll"] });
  });

  it("are the two hundred latest, so the list never grows without end", async () => {
    const { store } = phone();
    const many = Array.from({ length: 200 }, (_, at) => `flash:${at}`);
    await noteTold(store, "fair", many);
    await noteTold(store, "fair", ["flash:200"]);
    const told = (await known("fair"))?.told;
    expect(told).toHaveLength(200);
    expect([told?.[0], told?.at(-1)]).toEqual(["flash:1", "flash:200"]);
  });

  it("start anew from anything the phone cannot read", async () => {
    for (const broken of ["{", "[]", JSON.stringify({ fair: { told: "flash", seen: 4 } })]) {
      emptyToldCards();
      const { store } = phone(broken);
      await recallToldCards(store, "fair");
      expect(await known("fair")).toEqual({});
    }
  });
});
