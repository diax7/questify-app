import { officialRules } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { clausesOf, conditionsOf, rulesLinesOf, type RulesResult } from "#src/lib/event-rules.ts";

const found = (block: { ar: string[]; en: string[] } | null): RulesResult => ({
  kind: "found",
  rules: { block, text: { ar: null, en: null } },
});

describe("rulesLinesOf", () => {
  it("takes the block's lines in the page's language", () => {
    const result = found({ ar: ["سطر"], en: ["A line", "Another"] });
    expect(rulesLinesOf(result, "en")).toEqual(["A line", "Another"]);
    expect(rulesLinesOf(result, "ar")).toEqual(["سطر"]);
  });

  it("is null without a block", () => {
    expect(rulesLinesOf(found(null), "en")).toBeNull();
  });

  it("is null for every answer that is not the rules", () => {
    expect(rulesLinesOf({ kind: "throttled", wait: null }, "en")).toBeNull();
    expect(rulesLinesOf({ kind: "unavailable" }, "ar")).toBeNull();
    expect(rulesLinesOf({ kind: "not_found" }, "en")).toBeNull();
  });
});

const prize = (rankFrom: number, rankTo: number, en: string, ar: string) => ({
  rankFrom,
  rankTo,
  name: { ar, en },
});

/** The rules as the server writes them. */
const written = officialRules({
  rankPrizes: true,
  prizes: [
    prize(1, 1, "The golden lantern", "الفانوس الذهبي"),
    prize(2, 3, "Dinner: for two", "عشاء: لشخصين"),
  ],
  organizer: "Lantern Society",
  endsAt: new Date("2026-12-29T20:30:00Z"),
  timezone: "Asia/Riyadh",
  claimUntil: null,
  text: { ar: null, en: null },
});

describe("clausesOf", () => {
  it("makes one group of the number of winners and the prizes, in both languages", () => {
    for (const language of ["ar", "en"] as const) {
      const clauses = clausesOf(written?.block?.[language] ?? [], language);
      expect(clauses.map(({ kind }) => kind).join(" ")).toBe(
        "plain plain plain plain winners place place plain plain",
      );
    }
  });

  it("splits a prize's line after its ranks and changes no word", () => {
    const places = clausesOf(written?.block?.en ?? [], "en").filter(({ kind }) => kind === "place");
    expect(places).toEqual([
      expect.objectContaining({ ranks: "Rank 1:", prize: "The golden lantern" }),
      expect.objectContaining({ ranks: "Ranks 2 to 3:", prize: "Dinner: for two" }),
    ]);
    const arabic = clausesOf(written?.block?.ar ?? [], "ar").filter(({ kind }) => kind === "place");
    expect(arabic).toEqual([
      expect.objectContaining({ ranks: "المركز 1:", prize: "الفانوس الذهبي" }),
      expect.objectContaining({ ranks: "المراكز 2 إلى 3:", prize: "عشاء: لشخصين" }),
    ]);
  });

  it("leaves lines without a prize as they are", () => {
    expect(clausesOf(["One", "Two"], "en")).toEqual([
      { kind: "plain", line: "One" },
      { kind: "plain", line: "Two" },
    ]);
  });
});

describe("conditionsOf", () => {
  it("breaks one paragraph after each condition", () => {
    expect(conditionsOf("Play once. The quiz pays 2.5 points. No shouting! ", "en")).toEqual([
      "Play once.",
      "The quiz pays 2.5 points.",
      "No shouting!",
    ]);
    expect(conditionsOf("أنجز كل مهمة مرة واحدة. لا يؤثر الصرف في ترتيبك.", "ar")).toEqual([
      "أنجز كل مهمة مرة واحدة.",
      "لا يؤثر الصرف في ترتيبك.",
    ]);
  });

  it("keeps a condition's number with it", () => {
    expect(
      conditionsOf("1. You must be 18 or older. 2. One prize for each person. (3). Be kind.", "en"),
    ).toEqual(["1. You must be 18 or older.", "2. One prize for each person.", "(3). Be kind."]);
    expect(conditionsOf("1. يجب أن يكون عمرك 18 أو أكثر. 2. جائزة واحدة لكل شخص.", "ar")).toEqual([
      "1. يجب أن يكون عمرك 18 أو أكثر.",
      "2. جائزة واحدة لكل شخص.",
    ]);
  });

  it("does not break a line after an initial or a title", () => {
    expect(conditionsOf("Meet at the St. Regis. Eng. Sara and Dr. Omar decide.", "en")).toEqual([
      "Meet at the St. Regis.",
      "Eng. Sara and Dr. Omar decide.",
    ]);
    expect(conditionsOf("يحكم بينكم د. أحمد وم. سارة. قرارهما نهائي.", "ar")).toEqual([
      "يحكم بينكم د. أحمد وم. سارة.",
      "قرارهما نهائي.",
    ]);
    expect(conditionsOf("Prizes are handed over by Omar B.", "en")).toEqual([
      "Prizes are handed over by Omar B.",
    ]);
  });

  it("keeps a date, a time and an amount whole", () => {
    expect(
      conditionsOf(
        "The draw is on Sat. 27 Dec. at 8 p.m. sharp. It is worth approx. SAR 500.",
        "en",
      ),
    ).toEqual(["The draw is on Sat. 27 Dec. at 8 p.m. sharp.", "It is worth approx. SAR 500."]);
    expect(conditionsOf("Collect your prize by Dec. 29. Bring your ID.", "en")).toEqual([
      "Collect your prize by Dec. 29.",
      "Bring your ID.",
    ]);
    const span = "المكتب مفتوح من 5 م. إلى 9 م. يوميًا.";
    expect(conditionsOf(span, "ar")).toEqual([span]);
  });

  it("breaks it after a number that ends a condition, before the number of the next", () => {
    expect(
      conditionsOf(
        "1. You must be over 18. 2. Teams of 3. 3. The prize is SAR 500. 4. Be kind.",
        "en",
      ),
    ).toEqual([
      "1. You must be over 18.",
      "2. Teams of 3.",
      "3. The prize is SAR 500.",
      "4. Be kind.",
    ]);
  });

  it("breaks it after a short last word", () => {
    expect(conditionsOf("Bring your ID. Meet us in hall 3B. We can't wait.", "en")).toEqual([
      "Bring your ID.",
      "Meet us in hall 3B.",
      "We can't wait.",
    ]);
    // The mark over a letter does not make a word of the letter after it.
    expect(conditionsOf("يُمنع أي تصرّف. الجائزة لك.", "ar")).toEqual([
      "يُمنع أي تصرّف.",
      "الجائزة لك.",
    ]);
  });

  it("has no conditions in an empty text", () => {
    expect(conditionsOf("  ", "en")).toEqual([]);
  });

  it("keeps a text with line breaks of its own as it was typed", () => {
    expect(conditionsOf("First. Second.\n\nThird.", "en")).toEqual(["First. Second.\n\nThird."]);
  });
});
