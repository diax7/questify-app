import { describe, expect, it } from "vitest";
import { OWNER_KEY, type AuthedResult } from "#src/api/session.ts";
import {
  keptOperatorEvents,
  loadOperatorEvents,
  OPERATOR_EVENTS_KEY,
} from "#src/operator/kept-events.ts";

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

function phone(owner: string | null = "noura") {
  const kept = new Map<string, string>(owner === null ? [] : [[OWNER_KEY, owner]]);
  return {
    kept,
    getItem: async (key: string) => kept.get(key) ?? null,
    setItem: async (key: string, value: string) => void kept.set(key, value),
    removeItem: async (key: string) => void kept.delete(key),
  };
}

const answers = (answer: AuthedResult, before: () => void = () => undefined) => ({
  request: async () => {
    before();
    return answer;
  },
});
const listed = (...events: unknown[]): AuthedResult => ({
  kind: "ok",
  status: 200,
  body: { events },
  headers: new Headers(),
});

describe("the events a person staffs, on this phone", () => {
  it("are there at the next start, also when they can't be read", async () => {
    const store = phone();
    expect(await keptOperatorEvents(store)).toBeNull();
    expect(await loadOperatorEvents(answers(listed(FAIR)), store)).toEqual([FAIR]);
    expect(await loadOperatorEvents(answers({ kind: "network" }), store)).toBeNull();
    expect(await keptOperatorEvents(store)).toEqual([FAIR]);
  });

  it("go once the server says there are none any more", async () => {
    const store = phone();
    await loadOperatorEvents(answers(listed(FAIR)), store);
    await loadOperatorEvents(answers(listed()), store);
    expect(await keptOperatorEvents(store)).toEqual([]);
  });

  it("belong to the person who is signed in", async () => {
    const store = phone();
    await loadOperatorEvents(answers(listed(FAIR)), store);
    store.kept.set(OWNER_KEY, "sara");
    expect(await keptOperatorEvents(store)).toBeNull();
  });

  it("are not kept for nobody, nor for the next person when the answer comes after a sign-out", async () => {
    const nobody = phone(null);
    expect(await loadOperatorEvents(answers(listed(FAIR)), nobody)).toEqual([FAIR]);
    expect(nobody.kept.has(OPERATOR_EVENTS_KEY)).toBe(false);

    const store = phone();
    const left = answers(listed(FAIR), () => store.kept.set(OWNER_KEY, "sara"));
    await loadOperatorEvents(left, store);
    expect(store.kept.has(OPERATOR_EVENTS_KEY)).toBe(false);
  });

  it("vanish again when the sign-out comes while they are being written", async () => {
    const store = phone();
    const slow = {
      ...store,
      setItem: async (key: string, value: string) => {
        store.kept.delete(OWNER_KEY);
        store.kept.set(key, value);
      },
    };
    await loadOperatorEvents(answers(listed(FAIR)), slow);
    expect(store.kept.has(OPERATOR_EVENTS_KEY)).toBe(false);
  });

  it("are read without the rows this app does not know, and a broken copy is none", async () => {
    const store = phone();
    store.kept.set(
      OPERATOR_EVENTS_KEY,
      JSON.stringify({ owner: "noura", events: [FAIR, { id: 1 }] }),
    );
    expect(await keptOperatorEvents(store)).toEqual([FAIR]);
    for (const broken of ["{", "[]", "null", '{"owner":"noura"}']) {
      store.kept.set(OPERATOR_EVENTS_KEY, broken);
      expect(await keptOperatorEvents(store)).toBeNull();
    }
  });
});
