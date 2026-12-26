import { describe, expect, it } from "vitest";
import { DEFAULT_TERMS } from "#src/config/terms";
import { hasOneLanguage, wordsInOneLanguage } from "./one-language";

const quiz = (choice: unknown) => ({
  questions: [{ text: { ar: "كم؟", en: "How many?" }, choices: [{ id: "a", text: choice }] }],
});

describe("hasOneLanguage", () => {
  it("is a pair of which exactly one language is written", () => {
    expect(hasOneLanguage({ ar: "أهلًا", en: null })).toBe(true);
    expect(hasOneLanguage({ ar: "", en: "Hello" })).toBe(true);
    expect(hasOneLanguage({ en: "Hello" })).toBe(true);
    expect(hasOneLanguage({ ar: "أهلًا", en: "Hello" })).toBe(false);
    expect(hasOneLanguage({ ar: "PS5", en: "PS5" })).toBe(false);
  });

  it("does not take a pair with neither, or with blanks only, for a text", () => {
    expect(hasOneLanguage({ ar: null, en: null })).toBe(false);
    expect(hasOneLanguage({ ar: " ", en: "" })).toBe(false);
  });

  it("finds a pair however deep it stands, and nothing in what holds no pair", () => {
    expect(hasOneLanguage(quiz({ ar: "ثلاثة" }))).toBe(true);
    expect(hasOneLanguage(quiz({ ar: "ثلاثة", en: "Three" }))).toBe(false);
    for (const nothing of [null, undefined, "ar", 3, [], {}, { game: "catch", levels: [1, 2] }]) {
      expect(hasOneLanguage(nothing)).toBe(false);
    }
  });
});

describe("wordsInOneLanguage", () => {
  it("is false for an event that keeps Questify's words, and for a word in both", () => {
    expect(wordsInOneLanguage({ terms: null, texts: null })).toBe(false);
    const quest = {
      ...DEFAULT_TERMS.quest,
      ar: { one: "مغامرة", many: "مغامرات" },
      en: { one: "adventure", many: "adventures" },
    };
    expect(wordsInOneLanguage({ terms: { quest }, texts: null })).toBe(false);
    const texts = { ar: { "nav.quests": "المغامرات" }, en: { "nav.quests": "Adventures" } };
    expect(wordsInOneLanguage({ terms: null, texts })).toBe(false);
  });

  it("is true once a word or a name of the bar was written in one language and holds it in both", () => {
    const quest = {
      ...DEFAULT_TERMS.quest,
      ar: { one: "adventure", many: "adventures" },
      en: { one: "adventure", many: "adventures" },
    };
    expect(wordsInOneLanguage({ terms: { quest }, texts: null })).toBe(true);
    const texts = { ar: { "nav.quests": "المغامرات" }, en: { "nav.quests": "المغامرات" } };
    expect(wordsInOneLanguage({ terms: null, texts })).toBe(true);
  });
});
