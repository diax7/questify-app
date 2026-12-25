import { describe, expect, it } from "vitest";
import { z } from "zod";
import { arabicText, cleanText, englishText } from "#src/text/bilingual";
import { asWritten, eitherLanguage, filledIn } from "#src/text/one-language";

const GATE = { ar: "بوابة الواحة", en: "Oasis gate" };

describe("words in both languages", () => {
  it("are the text's own where both are written", () => {
    expect(filledIn(GATE)).toEqual(GATE);
  });

  it("are the other language's where one is not written, blank, null or left out", () => {
    const english = { ar: GATE.en, en: GATE.en };
    for (const ar of ["", "  ", null, undefined]) {
      expect(filledIn({ ar, en: GATE.en })).toEqual(english);
    }
    expect(filledIn({ ar: GATE.ar })).toEqual({ ar: GATE.ar, en: GATE.ar });
  });

  it("are empty when neither is written", () => {
    expect(filledIn({ ar: " ", en: null })).toEqual({ ar: "", en: "" });
  });
});

describe("a text as it was written", () => {
  it("has the language whose letters it is in, when it is the same in both", () => {
    expect(asWritten({ ar: GATE.en, en: GATE.en })).toEqual({ ar: "", en: GATE.en });
    expect(asWritten({ ar: GATE.ar, en: GATE.ar })).toEqual({ ar: GATE.ar, en: "" });
    expect(asWritten({ ar: "لقاء DEV 2030", en: "لقاء DEV 2030" }).en).toBe("");
  });

  it("is left alone when the two differ, or when one is missing", () => {
    expect(asWritten(GATE)).toEqual(GATE);
    expect(asWritten({ ar: null, en: GATE.en })).toEqual({ ar: null, en: GATE.en });
  });

  it("comes back the same however often it is stored and read", () => {
    for (const text of [GATE, { ar: "", en: GATE.en }, { ar: GATE.ar, en: "" }]) {
      expect(asWritten(filledIn(text))).toEqual(text);
    }
  });
});

describe("the check of a text in both languages", () => {
  const strict = eitherLanguage(arabicText(20), englishText(20));
  const issues = (value: unknown): readonly string[] =>
    strict.safeParse(value).error?.issues.map(({ path }) => path.join(".")) ?? [];

  it("takes one language, answers words in both, and takes its own answer again", () => {
    const stored = { ar: GATE.en, en: GATE.en };
    expect(strict.parse({ en: ` ${GATE.en} ` })).toEqual(stored);
    expect(strict.parse({ ar: "", en: GATE.en })).toEqual(stored);
    expect(strict.parse(stored)).toEqual(stored);
    expect(strict.parse(GATE)).toEqual(GATE);
  });

  it("keeps the rules of the language that is written, and names it", () => {
    expect(issues({ ar: "", en: "x".repeat(21) })).toEqual(["en"]);
    expect(issues({ ar: "Gate", en: "" })).toEqual(["ar"]);
    expect(issues({ ar: "Gate", en: "بوابة" })).toEqual(["ar", "en"]);
    const broken = strict.safeParse({ ar: "Gate", en: "" }).error?.issues[0];
    expect(broken?.message).toBe("must be written in Arabic");
  });

  it("names both fields when neither is written", () => {
    for (const value of [{}, { ar: "", en: " " }, { ar: null, en: null }]) {
      expect(issues(value)).toEqual(["ar", "en"]);
    }
  });

  it("lets a rule over the whole form be said beside a text that is not written", () => {
    const form = z
      .strictObject({ name: strict, from: z.number(), to: z.number() })
      .refine(({ from, to }) => from < to, { path: ["to"], message: "must rise" });
    const checked = form.safeParse({ name: { ar: "", en: "" }, from: 2, to: 1 });
    expect(checked.success).toBe(false);
    expect(checked.error?.issues.map(({ path }) => path.join("."))).toEqual([
      "name.ar",
      "name.en",
      "to",
    ]);
  });

  it("refuses anything that is not a text in two languages", () => {
    for (const value of [null, undefined, "Gate", 7, [], { ...GATE, fr: "Porte" }, { ar: 7 }]) {
      expect(strict.safeParse(value).success).toBe(false);
    }
    const loose = eitherLanguage(cleanText(20), cleanText(20));
    expect(loose.safeParse({ ar: "Gate", en: "Gate", fr: "Porte" }).success).toBe(false);
  });
});
