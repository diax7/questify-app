import { describe, expect, it } from "vitest";
import { OWNER_KEY } from "#src/api/session.ts";
import { HOMES_KEY, dropHome, keepHome, keptHome, keptLaunchEvent } from "#src/event/kept-homes.ts";
import { forget, type KeyValueStore } from "#src/event/launch.ts";

const HOUR = 3_600_000;
const NOW = Date.parse("2026-11-01T12:00:00Z");
const at = (hours: number) => new Date(NOW + hours * HOUR).toISOString();

const memoryStore = (initial: Record<string, string> = {}) => {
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
  return { store, data };
};

/** Home as the server sends it for an event that began an hour ago and ends in five. */
const body = (id: string, event: Record<string, unknown> = {}, standing: unknown = undefined) => ({
  event: {
    id,
    name: { ar: null, en: id },
    venue: { ar: null, en: null },
    startsAt: at(-1),
    endsAt: at(5),
    timezone: "Asia/Riyadh",
    statusNow: "live",
    ...event,
  },
  standing: standing ?? { status: "active", score: 5, balance: 5, questsDone: 1, questsTotal: 3 },
  upNext: null,
  rankingOn: true,
  help: { unread: 2 },
});

describe("the Homes a phone keeps", () => {
  it("gives an event's Home back as a fresh answer reads", async () => {
    const { store } = memoryStore({ [OWNER_KEY]: "p" });
    await keepHome(store, "a", body("a"), NOW);
    expect(await keptHome(store, "a")).toMatchObject({
      event: { id: "a", rehearsal: false },
      standing: { score: 5 },
      helpUnread: 2,
    });
    expect(await keptHome(store, "b")).toBeUndefined();
  });

  it("keeps the newest answer of an event, and three events at most", async () => {
    const { store, data } = memoryStore({ [OWNER_KEY]: "p" });
    for (const [order, id] of ["a", "b", "c", "a", "d"].entries()) {
      await keepHome(store, id, body(id), NOW + order);
    }
    // `b` was read longest ago; `a` was read again after it.
    expect(Object.keys(JSON.parse(data.get(HOMES_KEY) ?? "")).sort()).toEqual(["a", "c", "d"]);
  });

  it("keeps nothing of an answer that comes after the sign-out", async () => {
    const { store, data } = memoryStore();
    await keepHome(store, "a", body("a"), NOW);
    expect(data.has(HOMES_KEY)).toBe(false);
  });

  it("leaves nothing behind when the sign-out empties the phone while it writes", async () => {
    for (const change of [
      (store: KeyValueStore) => keepHome(store, "a", body("a"), NOW),
      (store: KeyValueStore) => dropHome(store, "b"),
    ]) {
      const { store, data } = memoryStore({ [OWNER_KEY]: "p" });
      await keepHome(store, "c", body("c"), NOW);
      const signedOutMeanwhile: KeyValueStore = {
        ...store,
        setItem: (key, value) => {
          data.clear();
          return store.setItem(key, value);
        },
      };
      await change(signedOutMeanwhile);
      expect([...data.keys()]).toEqual([]);
    }
  });

  it("drops an event that is gone, with the rest of what the phone knew of it", async () => {
    const { store } = memoryStore({ [OWNER_KEY]: "p" });
    await keepHome(store, "a", body("a"), NOW);
    await keepHome(store, "b", body("b"), NOW);
    await forget(store, "a");
    expect(await keptHome(store, "a")).toBeUndefined();
    await dropHome(store, "b");
    expect(await keptHome(store, "b")).toBeUndefined();
  });

  it("shows nothing for a copy this build cannot read, and never fails on a broken store", async () => {
    for (const stored of [
      "not json",
      "[1]",
      '{"a": 5}',
      '{"a": {"at": 1, "body": {"event": 1}}}',
    ]) {
      const { store } = memoryStore({ [HOMES_KEY]: stored });
      expect(await keptHome(store, "a")).toBeUndefined();
      expect(await keptLaunchEvent(store, {}, NOW)).toBeNull();
    }
    const broken: KeyValueStore = {
      getItem: () => Promise.reject(new Error("disk")),
      setItem: () => Promise.reject(new Error("disk")),
      removeItem: () => Promise.reject(new Error("disk")),
    };
    await expect(keepHome(broken, "a", body("a"), NOW)).resolves.toBeUndefined();
    await expect(keptLaunchEvent(broken, {}, NOW)).resolves.toBeNull();
  });
});

/** What opens for these kept Homes, each read at `NOW - 1 h`, on a phone that opened them at `recent`. */
const opens = async (
  homes: Readonly<Record<string, unknown>>,
  recent: Readonly<Record<string, number>> = {},
  now = NOW,
) => {
  const { store } = memoryStore({
    [HOMES_KEY]: JSON.stringify(
      Object.fromEntries(
        Object.entries(homes).map(([id, kept]) => [id, { at: NOW - HOUR, body: kept }]),
      ),
    ),
  });
  return keptLaunchEvent(store, recent, now);
};

describe("the event the app opens on without asking (FR-624, FR-1610)", () => {
  it("is the event that is on now, the one used last when there are several", async () => {
    expect(await opens({ a: body("a") })).toBe("a");
    const both = { a: body("a"), b: body("b") };
    expect(await opens(both, { a: NOW - 5, b: NOW - 9 })).toBe("a");
    expect(await opens(both, { a: NOW - 9, b: NOW - 5 })).toBe("b");
  });

  it("knows the start and the end by the kept dates, whatever the status was then", async () => {
    const soon = body("a", { statusNow: "scheduled", startsAt: at(2) });
    expect(await opens({ a: soon })).toBeNull();
    expect(await opens({ a: soon }, {}, NOW + 3 * HOUR)).toBe("a");
    expect(await opens({ a: body("a") }, {}, NOW + 6 * HOUR)).toBeNull();
  });

  it("is never one that ended, was put away, has no dates, or that the player is not in", async () => {
    for (const event of [
      { statusNow: "ended" },
      { statusNow: "archived" },
      { statusNow: "draft" },
      { endsAt: null },
      { statusNow: "scheduled", startsAt: null },
    ]) {
      expect(await opens({ a: body("a", event) }), JSON.stringify(event)).toBeNull();
    }
    expect(await opens({ a: body("a", {}, { status: "pending" }) })).toBeNull();
    expect(await opens({ a: body("a", {}, { status: "declined" }) })).toBeNull();
    expect(await opens({})).toBeNull();
  });
});
