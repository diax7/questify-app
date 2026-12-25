import { describe, expect, it } from "vitest";
import type { PendingResult } from "#src/event/games.ts";
import { ROUNDS_KEY, keptRounds } from "#src/event/kept-rounds.ts";

const RESULT: PendingResult = {
  eventId: "e1",
  questId: "q1",
  roundId: "7",
  key: "k1",
  inputs: [{ at: 120, card: 3 }],
  claimed: { moves: 8 },
  deadlineAt: "2030-01-01T10:12:00Z",
  offsetMs: -250,
};

/** The phone's own store, as it stands when the app starts. */
function storeOf(text: string | null) {
  const items = new Map(text === null ? [] : [[ROUNDS_KEY, text]]);
  return {
    items,
    getItem: async (key: string) => items.get(key) ?? null,
    setItem: async (key: string, value: string) => void items.set(key, value),
    removeItem: async (key: string) => void items.delete(key),
  };
}

const broken = () => Promise.reject(new Error("full"));

describe("the results kept on the phone", () => {
  it("come back as they were written", async () => {
    const kept = keptRounds(storeOf(null));
    expect(await kept.read()).toEqual([]);
    kept.write([RESULT]);
    expect(await kept.read()).toEqual([RESULT]);
  });

  it.each([
    ["half a write", '[{"eventId":"e1"'],
    ["something else", '{"q1":true}'],
    ["a result of an older app", JSON.stringify([{ ...RESULT, key: undefined }, null, 7])],
  ])("leave out %s", async (_what, text) => {
    expect(await keptRounds(storeOf(text)).read()).toEqual([]);
  });

  it("are nothing on a phone whose store fails, and the game goes on", async () => {
    const kept = keptRounds({ getItem: broken, setItem: broken, removeItem: broken });
    expect(() => kept.write([RESULT])).not.toThrow();
    expect(await kept.read()).toEqual([]);
  });
});
