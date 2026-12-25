import { describe, expect, it } from "vitest";
import { findsText, foundIn, plainText, wordsTyped } from "#src/lib/find-text.ts";

describe("looking for a text", () => {
  it("reads both languages the way they are typed", () => {
    expect(plainText("  Ünique   Café ")).toBe("unique cafe");
    expect(plainText("مُهمّــة")).toBe("مهمه");
    expect(plainText("إلى أحمد")).toBe("الي احمد");
  });

  it("finds every word in any order, in any of the texts", () => {
    expect(findsText("quiz lantern", ["Lantern quiz", null])).toBe(true);
    expect(findsText("لغز فانوس", ["Lantern quiz", "لُغز الفانوس"])).toBe(true);
    expect(findsText("quiz camel", ["Lantern quiz"])).toBe(false);
  });

  it("finds everything with nothing typed", () => {
    expect(findsText("  ", ["Lantern quiz"])).toBe(true);
    expect(findsText("", [])).toBe(true);
  });
});

/** What stands out in a text for a search. */
const found = (text: string, query: string): readonly string[] =>
  foundIn(text, wordsTyped(query)).map(([from, to]) => text.slice(from, to));

describe("where the words of a search stand", () => {
  it("is told in the text as it is written, whatever case, accents and marks it has", () => {
    expect(found("Join the CAFÉ now", "cafe")).toEqual(["CAFÉ"]);
    expect(found("أكمِل المُهمّــة الآن", "المهمه")).toEqual(["مُهمّــة"]);
    expect(found("😀 Quiz", "quiz")).toEqual(["Quiz"]);
  });

  it("is every place of a word, and one stretch for words that stand together", () => {
    expect(found("Rewards you saved", "saved rewards")).toEqual(["Rewards", "saved"]);
    expect(found("Your saved rewards, saved", "saved your")).toEqual(["Your saved", "saved"]);
    expect(found("aaa", "aa")).toEqual(["aaa"]);
  });

  it("is nowhere for a word the text does not have, and with nothing typed", () => {
    expect(found("Lantern quiz", "camel")).toEqual([]);
    expect(found("Lantern quiz", " ")).toEqual([]);
  });
});
