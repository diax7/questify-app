import { MESSAGES, placeholdersOf } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { barOf } from "#src/lib/console-translations.ts";
import { exampleOf } from "#src/lib/text-example.ts";

/** Every text that can be changed and has a place that is filled in later. */
const open = Object.entries(MESSAGES).filter(
  ([key, { ar, en }]) =>
    barOf(key) === null && placeholdersOf(ar).length + placeholdersOf(en).length > 0,
);

const both = (key: string): readonly [string, string] => {
  const { ar = "", en = "" } = (MESSAGES as Record<string, { ar: string; en: string }>)[key] ?? {};
  return [exampleOf(key, en, "en"), exampleOf(key, ar, "ar")];
};

const numbersIn = (text: string): readonly string[] =>
  (text.match(/\d[\d,.:]*/g) ?? []).map((number) => number.replace(/[.:,]+$/, "")).toSorted();

describe("the example of a text", () => {
  it("has a value for every place of every text that can be changed, in both languages", () => {
    expect(open.length).toBeGreaterThan(400);
    const left = open.filter(([key]) => both(key).some((text) => /\{[a-zA-Z]/.test(text)));
    expect(left.map(([key]) => key)).toEqual([]);
  });

  it("holds the same numbers in both languages where both have the same places", () => {
    const unlike = open
      .filter(([, { ar, en }]) => placeholdersOf(ar).join() === placeholdersOf(en).join())
      .map(([key]) => ({ key, texts: both(key) }))
      .filter(({ texts: [en, ar] }) => numbersIn(en).join() !== numbersIn(ar).join());
    // "from day 2" is «من اليوم الثاني».
    expect(unlike.map(({ key }) => key)).toEqual(["streak.bonus"]);
  });

  it("reads as a player reads it, with the words of an event that renamed nothing", () => {
    expect(both("quests.pointsShort")).toEqual(["Points: 120", "نقاط: 120"]);
    expect(both("market.balance")).toEqual(["120 points", "نقاط: 120"]);
    expect(both("ranking.rowLabel")).toEqual([
      "Rank 3, @fahad, 1,240 points",
      "المركز 3، \u200e@fahad، نقاط: 1,240",
    ]);
  });

  it("takes the number that fits the form of the word beside it", () => {
    expect(both("questifyQuests.endsInFew")).toEqual(["Ends in 5 days", "ينتهي بعد 5 أيام"]);
    expect(both("questifyQuests.endsInMany")).toEqual(["Ends in 12 days", "ينتهي بعد 12 يومًا"]);
  });

  it("shows what is typed, also while a place is missing", () => {
    expect(exampleOf("quests.pointsShort", "You have {points}!", "en")).toBe("You have 120!");
  });
});
