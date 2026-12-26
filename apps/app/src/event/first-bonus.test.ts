import { MESSAGES, createTranslator, type Language } from "@questify/shared";
import { describe, expect, it } from "vitest";
import {
  firstBonusPaidOf,
  firstWords,
  liveFirstBonusOf,
  questFirstBonusOf,
  ribbonLines,
  stillOffers,
  withLiveLeft,
} from "#src/event/first-bonus.ts";
import { fetchLive, liveStateOf } from "#src/event/polls.ts";
import { stationResult } from "#src/operator/station.ts";

const translate = createTranslator(MESSAGES);
const tIn =
  (language: Language) =>
  (key: keyof typeof MESSAGES, params?: Readonly<Record<string, string | number>>) =>
    translate(key, language, params);
const OPEN = { points: 25, slots: 50, left: 12, mine: null };

describe("the first-N bonus's reads (T-313)", () => {
  it("reads the quests read's bonus, and none for a missing or malformed one", () => {
    expect(questFirstBonusOf(OPEN)).toEqual(OPEN);
    expect(questFirstBonusOf({ ...OPEN, mine: { place: 3 } })).toEqual({
      ...OPEN,
      mine: { place: 3 },
    });
    expect(questFirstBonusOf({ ...OPEN, mine: { place: "3" } })?.mine).toBeNull();
    for (const bad of [null, undefined, "x", { ...OPEN, left: -1 }, { ...OPEN, slots: 1.5 }]) {
      expect(questFirstBonusOf(bad)).toBeNull();
    }
  });

  it("reads a completion's bonus, won or all taken, and none for anything else", () => {
    expect(firstBonusPaidOf({ points: 25, place: 3, slots: 50 })).toEqual({
      points: 25,
      place: 3,
      slots: 50,
    });
    expect(firstBonusPaidOf({ points: 25, place: null, slots: 50 })?.place).toBeNull();
    expect(firstBonusPaidOf({ points: 25, slots: 50 })).toBeNull();
    expect(firstBonusPaidOf(null)).toBeNull();
  });

  it("reads the live bonuses, dropping malformed ones, and none from an older API", () => {
    expect(
      liveFirstBonusOf([
        { questId: "q1", left: 0, slots: 5 },
        { questId: "q2", left: "1", slots: 5 },
        "x",
      ]),
    ).toEqual([{ questId: "q1", left: 0, slots: 5 }]);
    expect(liveFirstBonusOf(undefined)).toEqual([]);
    expect(liveStateOf({ polls: [], closed: [] })?.firstBonus).toEqual([]);
    expect(
      liveStateOf({ polls: [], closed: [], firstBonus: [{ questId: "q1", left: 3, slots: 5 }] })
        ?.firstBonus,
    ).toEqual([{ questId: "q1", left: 3, slots: 5 }]);
  });
});

describe("the ribbon follows /live (CTO MAJOR 3)", () => {
  it("takes what is left from /live, keeps the quests read's count for a quest /live does not name", () => {
    const live = [{ questId: "q1", left: 0, slots: 40 }];
    expect(withLiveLeft(OPEN, "q1", live)).toEqual({ ...OPEN, left: 0, slots: 40 });
    expect(withLiveLeft(OPEN, "q2", live)).toEqual(OPEN);
    expect(withLiveLeft(null, "q1", live)).toBeNull();
    const mine = { ...OPEN, mine: { place: 2 } };
    expect(withLiveLeft(mine, "q1", live)).toEqual(mine);
  });

  it("still offers it only while one is left that this player does not have", () => {
    const offers = (bonus: typeof OPEN | null, live: number | null) =>
      stillOffers(
        { id: "q1", firstBonus: bonus },
        live === null ? [] : [{ questId: "q1", left: live, slots: 50 }],
      );
    expect([offers(OPEN, null), offers(OPEN, 1)]).toEqual([true, true]);
    expect([offers(OPEN, 0), offers({ ...OPEN, left: 0 }, null)]).toEqual([false, false]);
    expect(stillOffers({ id: "q1", firstBonus: { ...OPEN, mine: { place: 2 } } }, [])).toBe(false);
    expect([offers(null, 1), stillOffers(undefined, [])]).toEqual([false, false]);
  });

  it("reads only /live when what is left changes: never the quests", async () => {
    const asked: unknown[] = [];
    let left = 4;
    const session = {
      request: async (request: unknown) => {
        asked.push(request);
        return {
          kind: "ok",
          status: 200,
          body: { polls: [], closed: [], firstBonus: [{ questId: "q1", left, slots: 5 }] },
          headers: new Headers({}),
        } as never;
      },
    };
    const first = await fetchLive(session, "e1", null);
    left = 3;
    const second = await fetchLive(session, "e1", null);
    expect(first.kind === "state" ? first.state.firstBonus[0]?.left : undefined).toBe(4);
    expect(second.kind === "state" ? second.state.firstBonus[0]?.left : undefined).toBe(3);
    expect(asked).toEqual([
      { method: "GET", path: "/v1/events/e1/live" },
      { method: "GET", path: "/v1/events/e1/live" },
    ]);
  });
});

describe("the bonus in words, both languages, Western digits", () => {
  it("says the ribbon's three states", () => {
    expect(ribbonLines(OPEN, tIn("en"), "en")).toEqual({
      title: "First 50",
      detail: "+25 · 12 left",
    });
    expect(ribbonLines({ ...OPEN, left: 0 }, tIn("en"), "en").detail).toBe("All taken");
    expect(ribbonLines({ ...OPEN, mine: { place: 3 } }, tIn("en"), "en").detail).toBe(
      "You got bonus #3",
    );
    expect(ribbonLines(OPEN, tIn("ar"), "ar")).toEqual({
      title: "أول 50",
      detail: "‎+25 · بقي 12",
    });
    expect(ribbonLines({ ...OPEN, left: 0 }, tIn("ar"), "ar").detail).toBe("نفدت");
    expect(ribbonLines({ ...OPEN, mine: { place: 3 } }, tIn("ar"), "ar").detail).toBe(
      "حصلت على المكافأة رقم 3",
    );
  });

  it("does not count to one", () => {
    const one = { points: 5, slots: 1, left: 1, mine: null };
    expect(ribbonLines(one, tIn("en"), "en").title).toBe("The first");
    expect(ribbonLines(one, tIn("ar"), "ar").title).toBe("الأول فقط");
    expect(firstWords(1, "history.firstBonus", tIn("en"), "en")).toBe("The first");
    expect(firstWords(2, "moment.first", tIn("en"), "en")).toBe("Among the first 2");
  });

  it("tells a practice scan the bonus it would also earn", () => {
    expect(stationResult({ result: "completed", points: 10, bonusPoints: 25 })).toMatchObject({
      color: "green",
      bonusPoints: 25,
    });
    expect(stationResult({ result: "completed", points: 10 })).toMatchObject({ bonusPoints: null });
    expect(tIn("ar")("operator.practice.firstBonus", { points: 25 })).toContain("25");
  });
});
