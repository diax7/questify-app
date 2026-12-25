import { describe, expect, it } from "vitest";
import { OWNER_KEY } from "#src/api/session.ts";
import {
  dropShift,
  keepShift,
  keptShift,
  SHIFTS_KEY,
  stationAfter,
} from "#src/operator/kept-shift.ts";

const FAIR = {
  eventId: "e1",
  name: { ar: "ليالي الفوانيس", en: "Lantern Nights" },
  statusNow: "live",
  timezone: "Asia/Riyadh",
  abilities: ["scan_quests"],
  canPlay: false,
  questIds: [],
  enrollmentStatus: null,
};
const COFFEE = { questId: "q1", title: { ar: "القهوة", en: "Coffee" } };
const EMPTY = { event: null, station: null };

function phone(owner: string | null = "noura") {
  const kept = new Map<string, string>(owner === null ? [] : [[OWNER_KEY, owner]]);
  return {
    kept,
    getItem: async (key: string) => kept.get(key) ?? null,
    setItem: async (key: string, value: string) => void kept.set(key, value),
    removeItem: async (key: string) => void kept.delete(key),
  };
}

describe("the shift this phone keeps", () => {
  it("opens with the event and the station of the last time, in both languages", async () => {
    const store = phone();
    await keepShift(store, "e1", { event: FAIR }, 1);
    await keepShift(store, "e1", { station: COFFEE }, 2);
    expect(await keptShift(store, "e1")).toEqual({ event: FAIR, station: COFFEE });
    expect(await keptShift(store, "e2")).toEqual(EMPTY);
  });

  it("loses neither of two changes that come at the same moment", async () => {
    const store = phone();
    await Promise.all([
      keepShift(store, "e1", { event: FAIR }, 1),
      keepShift(store, "e1", { station: COFFEE }, 1),
    ]);
    expect(await keptShift(store, "e1")).toEqual({ event: FAIR, station: COFFEE });
  });

  it("belongs to the person who is signed in", async () => {
    const store = phone();
    await keepShift(store, "e1", { event: FAIR, station: COFFEE }, 1);
    store.kept.set(OWNER_KEY, "sara");
    expect(await keptShift(store, "e1")).toEqual(EMPTY);
    await keepShift(store, "e2", { station: COFFEE }, 2);
    expect(store.kept.get(SHIFTS_KEY)).not.toContain("Lantern Nights");
  });

  it("keeps nothing for a phone nobody is signed in on", async () => {
    const store = phone(null);
    await keepShift(store, "e1", { event: FAIR }, 1);
    expect(store.kept.has(SHIFTS_KEY)).toBe(false);
  });

  it("forgets an event this person no longer works at, and only that one", async () => {
    const store = phone();
    await keepShift(store, "e1", { event: FAIR }, 1);
    await keepShift(store, "e2", { station: COFFEE }, 2);
    await dropShift(store, "e1");
    expect(await keptShift(store, "e1")).toEqual(EMPTY);
    expect(await keptShift(store, "e2")).toEqual({ event: null, station: COFFEE });
  });

  it("keeps the last three events", async () => {
    const store = phone();
    for (const [at, eventId] of ["e1", "e2", "e3", "e4"].entries()) {
      await keepShift(store, eventId, { station: COFFEE }, at);
    }
    expect(await keptShift(store, "e1")).toEqual(EMPTY);
    expect((await keptShift(store, "e2")).station).toEqual(COFFEE);
    expect((await keptShift(store, "e4")).station).toEqual(COFFEE);
  });

  it.each(["{", "null", "[]", '{"owner":"noura"}', '{"owner":"noura","shifts":{"e1":{"at":1}}}'])(
    "starts anew from a book it cannot read: %s",
    async (text) => {
      const store = phone();
      store.kept.set(SHIFTS_KEY, text);
      expect(await keptShift(store, "e1")).toEqual(EMPTY);
      await keepShift(store, "e1", { station: COFFEE }, 1);
      expect((await keptShift(store, "e1")).station).toEqual(COFFEE);
    },
  );
});

const station = (questId: string, en: string) => ({
  questId,
  title: { ar: null, en },
  points: 10,
  doneToday: 0,
  doneTotal: 0,
  challenge: false,
  opensAt: null,
  closesAt: null,
});
const at = (questId: string, en: string) => ({ questId, title: { ar: null, en } });

describe("stationAfter", () => {
  const [coffee, tea] = [station("q1", "Coffee"), station("q2", "Tea")];

  it("picks the only station there is, and none among several", () => {
    expect(stationAfter([coffee], null)).toEqual(at("q1", "Coffee"));
    expect(stationAfter([coffee, tea], null)).toBeNull();
    expect(stationAfter([], at("q1", "Coffee"))).toBeNull();
  });

  it("stays at the picked one, with its new name when it was renamed", () => {
    const picked = at("q2", "Tea");
    expect(stationAfter([coffee, tea], picked)).toBe(picked);
    expect(stationAfter([coffee, station("q2", "Mint tea")], picked)).toEqual(at("q2", "Mint tea"));
  });

  it("leaves a station that is gone, and puts no other one in its place", () => {
    expect(stationAfter([coffee, tea], at("q9", "Old"))).toBeNull();
    expect(stationAfter([coffee], at("q9", "Old"))).toBeNull();
  });
});
