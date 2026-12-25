import { DEFAULT_TERMS, MESSAGES, NO_OVERRIDES, createTranslator } from "@questify/shared";
import { describe, expect, it } from "vitest";
import type { Category, Quest } from "#src/event/quests-api.ts";
import { withWords } from "#src/i18n/words.ts";
import { aQuest, aStage } from "#src/testing/quests.ts";
import { isNamed, stageOf, startsFolded } from "#src/trail/stage-state.ts";
import type { Speech } from "#src/trail/stop-state.ts";

const translate = createTranslator(MESSAGES, NO_OVERRIDES);
const speech = (language: "ar" | "en"): Speech => ({
  t: withWords((key, params) => translate(key, language, params), DEFAULT_TERMS, language),
  language,
  timeZone: "Asia/Riyadh",
  terms: DEFAULT_TERMS,
  live: [],
  now: Date.parse("2026-12-24T12:00:00Z"),
});

const DONE: Partial<Quest> = { state: "done", done: 1, earned: 10 };
const three = (...fields: Partial<Quest>[]) =>
  [0, 1, 2].map((index) => aQuest(`q${index}`, fields[index] ?? {}));
const sign = (rules: Partial<Category>, quests = three(DONE), language: "ar" | "en" = "en") =>
  stageOf(aStage("Night Souk", quests, rules), speech(language));

describe("a stage's sign", () => {
  it("counts its finished quests as the header does, and raises its flag by the server's rule", () => {
    expect(sign({})).toMatchObject({ name: "Night Souk", finished: 1, total: 3, done: false });
    expect(sign({}, three(DONE, DONE, DONE)).done).toBe(true);
    // Done once is enough for the stage, though the quest can be done again and does not count as finished.
    const again = three(DONE, DONE, { state: "open", repeatCap: 3, done: 1 });
    expect(sign({}, again)).toMatchObject({ finished: 2, done: true });
  });

  it("sums up its points and quests on one line for when it is folded", () => {
    expect(sign({}).summary).toBe("10 of 30 points · 1 of 3 quests");
    expect(sign({}, undefined, "ar").summary).toBe("نقاط: 10 من 30 · مهام: 1 من 3");
  });

  it("shows what it pays: the bonus ahead, the one earned, and double points before either", () => {
    const bonus = { points: 50, earned: 0, settled: false, item: null };
    const said = "Completion bonus: +50";
    expect(sign({ bonus }).prize).toEqual({ label: "\u2066+50\u2069", tone: "hot", said });
    expect(sign({ bonus: { ...bonus, earned: 50, settled: true } }).prize?.tone).toBe("good");
    expect(sign({ bonus: { ...bonus, settled: true } }).prize).toBeNull();
    // Of a stage that starts again: yesterday's was earned, today's is still ahead.
    const today = sign({ bonus: { ...bonus, earned: 100 } });
    expect(today.prize).toEqual({ label: "\u2066+50\u2069", tone: "hot", said });
    expect(today.said).toContain(said);
    const boost = { multiplier: 2, endsAt: "2026-12-24T13:00:00Z" };
    const both = `×2, ${said}`;
    expect(sign({ boost }).prize).toEqual({ label: "×2", tone: "hot", art: "bolt", said: "×2" });
    expect(sign({ bonus, boost }).prize).toMatchObject({ label: "×2", said: both });
    expect(sign({ bonus, boost }).said).toContain(both);
    const earned = { ...bonus, earned: 50, settled: true };
    const finished = sign({ bonus: earned, boost }, three(DONE, DONE, DONE));
    expect(finished.prize).toMatchObject({ label: "\u2066+50\u2069", tone: "good" });
    expect(finished.said).not.toContain("×2");
    const over = three(DONE, { state: "closed" }, { state: "closed" });
    expect(sign({ boost }, over).prize).toBeNull();
  });

  it("says why it is shut, once and for all of its quests", () => {
    const shut = (lock: Quest["lock"]) =>
      three({ state: "locked", lock }, { state: "locked", lock }, { state: "locked", lock });
    const after = { unlockAfter: { id: "s0", name: { ar: null, en: "Lantern Gate" } } };
    expect(sign(after, shut("category_locked")).shut).toBe("Opens after you finish Lantern Gate");
    expect(sign(after).shut).toBeNull();
    const opens = { opensAt: "2026-12-25T13:00:00Z" };
    expect(sign(opens, shut("category_not_started")).shut).toBe(
      "Opens Fri, 25 Dec 2026, 16:00 (Riyadh time)",
    );
    expect(sign({}, shut(null)).shut).toBe("Locked for now");
    expect(sign({}, three({ state: "locked", lock: null })).shut).toBeNull();
  });

  it("gives what starts again and what it wins a line of their own, and leaves the order to the road", () => {
    const daily = { refresh: "daily", resetsAt: "2026-12-24T17:00:00Z" } as const;
    const item = { points: 0, earned: 0, settled: false, item: { ar: null, en: "Brass pin" } };
    const both = sign({ ...daily, bonus: item, orderMode: "in_order" });
    const [again, gift] = ["Resets daily, in 5 hours", "Complete it to win: Brass pin"];
    expect(both.facts).toEqual([
      { icon: "repeat-outline", words: again, said: again },
      { icon: "gift-outline", words: "Brass pin", said: gift },
    ]);
    expect(both.said).toContain(gift);
    expect(sign({ orderMode: "in_order" }).facts).toEqual([]);
  });

  it("is there for the only stage of an event when it says more than its name", () => {
    const sponsor = { name: { ar: "فوانيس", en: "Lamps" } };
    const alone = (rules: Partial<Category>, quests?: Quest[]) => isNamed(sign(rules, quests), 1);
    expect(alone({})).toBe(false);
    expect(isNamed(sign({}), 2)).toBe(true);
    const bonus = { points: 50, earned: 0, settled: false, item: null };
    expect(alone({ bonus })).toBe(true);
    expect(alone({ bonus: { ...bonus, points: 0, item: { ar: null, en: "Pin" } } })).toBe(true);
    expect(alone({ refresh: "daily", resetsAt: "2026-12-24T17:00:00Z" })).toBe(true);
    const shut = { state: "locked", lock: "category_not_started" } as const;
    expect(alone({ opensAt: "2026-12-25T13:00:00Z" }, three(shut, shut, shut))).toBe(true);
    const presented = stageOf(aStage("Night Souk", three()), speech("en"), sponsor);
    expect(isNamed(presented, 1)).toBe(true);
    expect(presented.said).toMatch(/, Presented by Lamps$/u);
  });
});

const many = (id: string, fields: Partial<Quest>, count: number) =>
  aStage(
    id,
    Array.from({ length: count }, (_, index) => aQuest(`${id}${index}`, fields)),
  );

describe("how the trail starts", () => {
  it("folds a finished stage only on a trail of more than twenty quests", () => {
    const [done, open] = [many("a", DONE, 10), many("b", {}, 10)];
    expect(startsFolded(done, [done, open])).toBe(false);
    const longer = many("b", {}, 11);
    expect(startsFolded(done, [done, longer])).toBe(true);
    expect(startsFolded(longer, [done, longer])).toBe(false);
    // One that can be done once more is not put out of sight.
    const again = many("c", { state: "open", repeatCap: 3, done: 1 }, 10);
    expect(startsFolded(again, [again, longer])).toBe(false);
    // The only stage is the whole road.
    const only = many("d", DONE, 21);
    expect(startsFolded(only, [only])).toBe(false);
  });
});
