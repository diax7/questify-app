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

  it("keeps a text with line breaks of its own as it was typed", () => {
    expect(conditionsOf("First. Second.\n\nThird.", "en")).toEqual(["First. Second.\n\nThird."]);
  });
});
