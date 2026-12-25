import { beforeEach, describe, expect, it } from "vitest";
import type { ShopView } from "#src/event/shop-api.ts";
import {
  TICKETS_KEY,
  emptyTickets,
  noteTickets,
  noteTorn,
  recallTickets,
  sameTickets,
  takenOf,
  ticketsOf,
  waitingOf,
  withTorn,
} from "#src/souk/ticket-memory.ts";

const TICKETS = [
  { id: "waits", status: "reserved" },
  { id: "taken", status: "handed_over" },
  { id: "before", status: "handed_over" },
  { id: "back", status: "cancelled" },
  { id: "late", status: "expired" },
  { id: "code", status: "delivered" },
];

describe("which ticket is torn", () => {
  it("is one that was shown waiting and that the desk has taken since", () => {
    expect(waitingOf(TICKETS)).toEqual(["waits"]);
    expect(takenOf(TICKETS, ["waits", "taken", "back", "late"])).toEqual(["taken"]);
  });

  it("is none on a phone that has not shown a ticket yet", () => {
    expect(takenOf(TICKETS, undefined)).toEqual([]);
    expect(takenOf(TICKETS, [])).toEqual([]);
  });

  it("is none that was torn under My QR: an older list has it waiting, and here it is used", () => {
    const shop = { redemptions: TICKETS } as unknown as ShopView;
    const { redemptions } = withTorn(shop, ["waits", "back"]);
    expect(redemptions.map(({ status }) => status)).toEqual([
      "handed_over",
      ...TICKETS.slice(1).map(({ status }) => status),
    ]);
    expect(withTorn(shop, undefined)).toEqual(shop);
  });

  it("knows when nothing new has to be kept", () => {
    expect(sameTickets(["a", "b"], ["b", "a"])).toBe(true);
    expect(sameTickets([], [])).toBe(true);
    for (const other of [undefined, ["a"], ["a", "c"], ["a", "b", "c"]])
      expect(sameTickets(["a", "b"], other)).toBe(false);
  });
});

describe("the tickets a phone remembers", () => {
  const kept = new Map<string, string>();
  const store = {
    getItem: async (key: string) => kept.get(key) ?? null,
    setItem: async (key: string, value: string) => void kept.set(key, value),
    removeItem: async (key: string) => void kept.delete(key),
  };
  beforeEach(() => {
    kept.clear();
    emptyTickets();
  });

  it("are there again after a restart, each event's own", async () => {
    await noteTickets(store, "fair", { live: ["a"] });
    await noteTickets(store, "show", { live: ["b"] });
    emptyTickets();
    expect(ticketsOf("fair")).toBeNull();
    await recallTickets(store, "fair");
    expect(ticketsOf("fair")).toEqual({ live: ["a"] });
  });

  it("no longer wait once they were torn under My QR, also after a restart", async () => {
    await noteTickets(store, "fair", { live: ["a", "b"] });
    emptyTickets();
    await noteTorn(store, "fair", "a");
    expect(ticketsOf("fair")).toEqual({ live: ["b"], torn: ["a"] });
    // The rewards of this event were not looked at yet, so none was shown waiting there.
    await noteTorn(store, "show", "c");
    expect(ticketsOf("show")).toEqual({ torn: ["c"] });
    emptyTickets();
    await recallTickets(store, "fair");
    expect(ticketsOf("fair")).toEqual({ live: ["b"], torn: ["a"] });
  });

  it("are the last few of those that were torn", async () => {
    const ids = Array.from({ length: 30 }, (_, at) => `t${at}`);
    for (const id of ids) await noteTorn(store, "fair", id);
    expect(ticketsOf("fair")?.torn).toEqual(ids.slice(10));
  });

  it("are none when what was kept cannot be read", async () => {
    for (const damaged of ["{", "[]", '{"fair":7}', '{"fair":{"live":"a","torn":{}}}']) {
      emptyTickets();
      kept.set(TICKETS_KEY, damaged);
      await recallTickets(store, "fair");
      expect(ticketsOf("fair")).toEqual({});
    }
    emptyTickets();
    kept.set(TICKETS_KEY, '{"fair":{"live":["a",3,null],"torn":[7,"b"]}}');
    await recallTickets(store, "fair");
    expect(ticketsOf("fair")).toEqual({ live: ["a"], torn: ["b"] });
  });
});
