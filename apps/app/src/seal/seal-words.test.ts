import { createTranslator, DEFAULT_TERMS, MESSAGES, type Language } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { CURRENCY_ART } from "#src/art/meaning.ts";
import { knownIcon } from "#src/event/amount.ts";
import { awardOf, type Award, type Paid } from "#src/event/award.ts";
import { paidExtrasOf } from "#src/event/quests-api.ts";
import { withWords } from "#src/i18n/words.ts";
import {
  besideOf,
  headingOf,
  linesOf,
  plus,
  rowsOf,
  spokenOf,
  sumOf,
  times,
  type Speech,
} from "#src/seal/seal-words.ts";
import { aQuest } from "#src/testing/quests.ts";

const quest = aQuest("sky", { points: 60, title: { ar: "اقرأ سماء الليل", en: "Read the sky" } });
const translate = createTranslator(MESSAGES);
const speech = (language: Language, ranked = true): Speech => ({
  t: withWords((key, params) => translate(key, language, params), DEFAULT_TERMS, language),
  language,
  terms: DEFAULT_TERMS,
  ranked,
});
const STANDING = { eventId: "event-1", balance: 120, rank: 9 };
const award = (paid: Partial<Paid> = {}, fields: Partial<Award> = {}): Award => ({
  ...awardOf(quest, { ...paidExtrasOf({}), points: 60, ...paid }, STANDING),
  ...fields,
});
/** A line without the marks that only hold a number together. */
const plain = (text = "") => text.replace(/[\u2066\u2069]/g, "");

const large = (one: Award) => {
  const heading = headingOf(one, speech("en"));
  return heading.kind === "points" ? heading.points : heading.text;
};
const lines = (one: Award) => linesOf(one, speech("en"));
/** What the row with the player's place says, or nothing when there is none. */
const place = (one: Award, ranked = true) =>
  plain(rowsOf(one, speech("en", ranked)).find(({ key }) => key === "rank")?.end?.text);

describe("what stands large under the seal", () => {
  it("is the points, and never a plus with nothing", () => {
    expect(large(award())).toBe(60);
    expect(large(award({ points: 0 }))).toBe("Read the sky");
    expect(large(award({ points: 0, quiz: { right: 0, total: 5 } }))).toBe("0 of 5 right");
    expect(large({ ...award({ points: 0 }), quest: null })).toBe("Done");
  });

  it("keeps a sign on its own side of the number in a line of Arabic", () => {
    expect([plus(60, "ar"), times(2, "ar")]).toEqual(["\u2066+60\u2069", "\u2066×2\u2069"]);
  });

  it("says under a boosted win how it came about, as one run in Arabic too, and nothing under any other", () => {
    expect(sumOf(award({}, { points: 30, boosted: 2 }), "ar")).toBe("\u206615 × 2\u2069");
    expect(sumOf(award({}, { points: 25, boosted: 2 }), "en")).toBe("\u2066×2\u2069");
    expect(sumOf(award(), "en")).toBeNull();
    expect(sumOf(award({ points: 0 }, { boosted: 2 }), "en")).toBeNull();
  });

  it("says when an answer waits for the team, and when it was on record already", () => {
    expect(large(award({ waiting: true }))).toBe("In review");
    expect(large(award({ points: 0, replayed: true }))).toBe("Already recorded");
  });
});

describe("the lines under it", () => {
  it("name the quest once, then what belongs to it", () => {
    expect(lines(award())).toEqual(["Read the sky"]);
    expect(lines(award({ points: 0 }))).toEqual([]);
    expect(lines(award({ quiz: { right: 3, total: 5 } }))).toEqual([
      "Read the sky",
      "3 of 5 right",
    ]);
    expect(lines(award({ met: { username: "sami" } }))).toEqual(["Read the sky", "You met @sami"]);
    expect(lines(award({}, { quest: null, paidIn: "elsewhere" }))).toEqual([
      "This code counted in another of your events.",
    ]);
  });
});

/** What stands beside the points of somebody who came too late for the bonus, and what is read out. */
const late = (language: Language, more: Partial<Award> = {}) => {
  const missed = { ...award({ boost: { multiplier: 2 } }), firstGone: true, ...more };
  const said = speech(language);
  return { lines: besideOf(missed, said).map(plain), said: spokenOf(missed, said) };
};

describe("beside the points", () => {
  it("says that the bonus went to somebody else, to the eye and to a screen reader", () => {
    expect(late("en").lines.at(-1)).toBe("The bonus is gone");
    expect(late("en").lines).toHaveLength(2);
    expect(late("en").said).toContain("The bonus is gone");
    expect(late("ar", { boosted: null }).lines).toEqual(["نفدت المكافأة"]);
    expect(late("en", { firstGone: false, boosted: null }).lines).toEqual([]);
  });
});

describe("the rows", () => {
  const everything = award({
    rank: 6,
    levelUp: { level: 2, title: { ar: "مستكشف", en: "Explorer" } },
    firstBonus: { points: 25, place: 3, slots: 50 },
    streakBonus: { points: 10, days: 5 },
    item: {
      name: { ar: "دبوس نحاسي", en: "Brass pin" },
      outcome: "pending",
      until: { at: "2026-12-24T18:00:00Z", timeZone: "Asia/Riyadh" },
    },
  });

  it("begin with the prize that can be missed and its whole deadline, and end with the place", () => {
    const rows = rowsOf(everything, speech("en"));
    expect(rows.map((row) => [row.key, row.title, plain(row.end?.text)])).toEqual([
      ["item", "Brass pin", ""],
      ["level", "Level 2 · Explorer", ""],
      ["first", "Among the first 50", "+25"],
      ["streak", "5-day streak", "+10"],
      ["rank", "Ranking", "#9 → #6"],
    ]);
    expect(rows[0]?.lead).toEqual({ art: "reward-pin" });
    expect(rows[0]?.note).toMatch(/^Collect by .*21:00/);
    expect(rows[1]).toMatchObject({ lead: { level: 2 } });
    expect(rows[2]?.lead).toEqual({ place: "3" });
  });

  it("show the purse a bonus went into, and say what a sign or an arrow means", () => {
    const [, , first, streak, rank] = rowsOf(everything, speech("en"));
    const coin = CURRENCY_ART[knownIcon(DEFAULT_TERMS.currency.icon)];
    expect(first?.end).toMatchObject({ coin, said: "+25 points" });
    expect(streak?.end).toMatchObject({ coin, said: "+10 points" });
    expect(rank?.end).not.toHaveProperty("coin");
    expect(rank?.end?.said).toBe("Rank 6");
  });

  it("read from the right in Arabic", () => {
    const rows = rowsOf(everything, speech("ar"));
    const ends = rows.map((row) => plain(row.end?.text));
    expect(ends).toEqual(["", "", "+25", "+10", "#9 ← #6"]);
    expect(rows[0]?.title).toBe("دبوس نحاسي");
  });

  it("never show a place that got worse, and none where the event has no ranking", () => {
    expect(place(award({ rank: 12 }))).toBe("#12");
    expect(place(award({ rank: 4 }, { before: { balance: null, rank: null } }))).toBe("#4");
    expect(place(award({ rank: 4 }), false)).toBe("");
    expect(place(award({ rank: null }))).toBe("");
    expect(place(award({ rank: 4 }, { quest: null, paidIn: "elsewhere" }))).toBe("");
    expect(place(award({ rank: 9, waiting: true }))).toBe("");
  });

  it("say what became of an item that was missed", () => {
    const gone = {
      name: { ar: "قميص", en: "T-shirt" },
      outcome: "out_of_stock",
      until: null,
    } as const;
    expect(rowsOf(award({ item: gone }), speech("en"))[0]?.note).toBe(
      "The T-shirt ran out; you got the points",
    );
    const waits = { ...gone, outcome: "pending" } as const;
    expect(rowsOf(award({ item: waits }), speech("en"))[0]).not.toHaveProperty("note");
  });
});

describe("what a screen reader says", () => {
  it("is one sentence with the quest, the points, the level and the place", () => {
    const level = { level: 2, title: { ar: "مستكشف", en: "Explorer" } };
    expect(plain(spokenOf(award({ rank: 6, levelUp: level }), speech("en")))).toBe(
      "Read the sky. +60 points. Level 2. Rank 6",
    );
    expect(spokenOf(award({ waiting: true }), speech("en"))).toBe("Read the sky. In review");
    expect(spokenOf(award({ points: 0 }), speech("en"))).toBe("Read the sky");
  });
});
