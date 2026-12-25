import { describe, expect, it } from "vitest";
import { DEFAULT_TERMS, wordParams, type EventTerms } from "#src/config/terms";
import type { Language } from "./digits";
import { MESSAGES } from "./messages";
import { createTranslator } from "./translate";

/**
 * The words an event can rename (FR-941, FR-942, ADR-058), over every text of the product: shown with an event's own
 * words no text still says one of Questify's, and none leaves a place unfilled. A new text that names a player, an
 * operator, a quest or a category says it with the event's word (`{playerMany}`; how is written at `wordParams`), or
 * better, without the noun.
 */

const word = (ar: readonly [string, string], en: readonly [string, string]) => ({
  ar: { one: ar[0], many: ar[1] },
  en: { one: en[0], many: en[1] },
});
const RENAMED: EventTerms = {
  ...DEFAULT_TERMS,
  player: word(["زائر", "زوّار"], ["visitor", "visitors"]),
  operator: word(["مضيف", "مضيفون"], ["host", "hosts"]),
  quest: word(["مغامرة", "مغامرات"], ["mission", "missions"]),
  category: word(["قسم", "أقسام"], ["chapter", "chapters"]),
};

/** The texts that keep Questify's own words: a key, or the start of several when it ends in a dot. */
const PLAIN: Readonly<Record<string, string>> = {
  // Questify's console and what it writes about: every event at once, so no event's words.
  "console.": "Questify's console",
  "hq.": "Questify's console",
  "suspend.": "Questify's console",
  "questifyHome.block.": "Questify's console: the blocks of Questify home",
  // Questify's own pages in the app, before or outside any event (FR-942).
  "onboarding.": "the first screens of the app",
  "questifyQuests.": "Questify's own quests",
  "sync.quest": "one of Questify's own quests is done",
  "signIn.profileTitle": "the name of a Questify account",
  "profile.public": "a Questify account's page",
  "ban.reason.": "the reasons for a ban from Questify",
  "visit.": "Questify's own front page",
  "alerts.type.sizeLimit": "an organizer's alerts, over all of their events",
  // The app's two modes have one name on Questify home and inside every event.
  "operator.mode": "the name of a mode of the app",
  "operator.switchToPlayer": "the name of a mode of the app",
  "shift.leave": "the name of a mode of the app",
  // An operator's own page of invitations and events: read outside the event, before its words are known.
  "invitePage.title": "an invitation, before the event's words are known",
  "operator.claimTitle": "an invitation, before the event's words are known",
  "operator.badge": "Questify home",
  "operator.removed": "Questify home",
  // The form that renames the words has to say which word it renames.
  "terms.": "the names of the words themselves",
  // Written by the API, which fills no words, and worded with the lawyer.
  "joinCard.": "the join card's own promise about a player's data",
  "names.locked": "about the join card's promise, with the lawyer",
  "rules.howWinners": "the contest rules, with the lawyer",
  "exports.csv.": "the column heads of a file the API writes",
};
const reasonFor = (key: string): string | undefined =>
  Object.keys(PLAIN).find((entry) => (entry.endsWith(".") ? key.startsWith(entry) : key === entry));

const QUESTIFY_WORD: Readonly<Record<Language, RegExp>> = {
  en: /\b(?:quests?|categor(?:y|ies)|players?|operators?)\b/i,
  // «يشغّلها» (to run a screen) is a verb, not the word: only a noun that starts with م is one.
  ar: /مهمة|مهام|فئة|فئات|لاعب|(?<![\u0621-\u064A])(?:و|ف)?(?:ال|لل|بال|ل|ب|ك)?مشغّ?ل/,
};
const PLACE = "\\{(?:quest|category|player|operator)(?:One|Many|OneCap|Cap|Heading)\\}";

/** The Arabic texts that are only the plural as it was typed, without its article. */
const BARE: Readonly<Record<string, string>> = {};

const LANGUAGES = ["ar", "en"] as const;
const KEYS = Object.keys(MESSAGES) as (keyof typeof MESSAGES)[];
const translate = createTranslator(MESSAGES);

/** Every text as an event with its own words shows it. Its other places are filled with a sign, never with a word. */
const shown = (key: keyof typeof MESSAGES, language: Language): string =>
  translate(key, language, wordParams(RENAMED, language)).replaceAll(/\{\w+\}/g, "…");

describe("the words an event renames", () => {
  it.each(LANGUAGES)("reach every text that names them (%s)", (language) => {
    const missed = KEYS.filter((key) => reasonFor(key) === undefined)
      .map((key) => ({ key, text: shown(key, language) }))
      .filter(({ text }) => QUESTIFY_WORD[language].test(text));
    expect(missed, "say it with the event's word, or without the noun").toEqual([]);
  });

  it("leave no place unfilled in any text", () => {
    const raw = LANGUAGES.flatMap((language) =>
      KEYS.filter((key) =>
        new RegExp(PLACE).test(translate(key, language, wordParams(RENAMED, language))),
      ),
    );
    expect(raw).toEqual([]);
  });

  it("stay out of a text only for a reason that still holds", () => {
    const needed = new Set(
      KEYS.filter((key) => LANGUAGES.some((l) => QUESTIFY_WORD[l].test(MESSAGES[key][l]))).map(
        reasonFor,
      ),
    );
    expect(Object.keys(PLAIN).filter((entry) => !needed.has(entry))).toEqual([]);
  });
});

describe("how a text uses a renamed word (ADR-058)", () => {
  it("never puts 'a' or 'an' before it: the word may start with any letter", () => {
    const wrong = KEYS.filter((key) => new RegExp(`\\ban? ${PLACE}`, "i").test(MESSAGES[key].en));
    expect(wrong).toEqual([]);
  });

  it("never joins the Arabic article to it", () => {
    const wrong = KEYS.filter((key) => new RegExp(`ال${PLACE}`).test(MESSAGES[key].ar));
    expect(wrong).toEqual([]);
  });

  // «المهام» on a tab, beside «الإعلانات» and «الرئيسية»: the form that has its article where a word can take one.
  it("names a page, a tab, a menu entry or a section in Arabic with its article: {questHeading}", () => {
    const plural = /^\{(?:quest|category|player|operator)(?:Many|Cap)\}$/;
    const bare = KEYS.filter((key) => plural.test(MESSAGES[key].ar));
    expect(bare.filter((key) => !(key in BARE))).toEqual([]);
    expect(Object.keys(BARE).filter((key) => !bare.some((found) => found === key))).toEqual([]);
  });

  it("keeps that form for a name that stands alone: inside a text the word is indefinite", () => {
    // One noun may stand before it («هدايا المغامرات»): the pair is still a heading and takes the definite word.
    const alone =
      /^(?:[\u0621-\u0652]+ )?\{\w+Heading\}(?: و(?:\{\w+Heading\}|ال[\u0621-\u0652]+))*$/;
    const wrong = KEYS.filter((key) => {
      const { ar, en } = MESSAGES[key];
      return (ar.includes("Heading}") && !alone.test(ar)) || en.includes("Heading}");
    });
    expect(wrong, "English has {questCap} for a heading").toEqual([]);
  });

  it("lets no Arabic word agree with it: an event's word may be masculine, feminine or a phrase", () => {
    const pointed = new RegExp(`(?<!\\S)[وفبل]?(?:هذا|هذه|هؤلاء|ذلك|تلك|أولئك) ${PLACE}`);
    const described = new RegExp(
      `\\{(?:\\w+One(?:Cap)?|(?:player|operator)(?:Many|Cap))\\} (?!مرة|لمدة|بال|بب)(?:[\\u0621-\\u0652]+ة|التي|الذي|الذين|أخرى|آخر|آخرون|واحد|جديد|جدد)(?![\\u0621-\\u0652])`,
    );
    const wrong = KEYS.filter((key) => {
      const { ar } = MESSAGES[key];
      return pointed.test(ar) || described.test(ar);
    });
    expect(wrong).toEqual([]);
  });

  // «لاعبون» shows its case: right as a heading, before a colon or as the subject of a verb, wrong anywhere else.
  it("uses the Arabic plural of a person only as a heading, a label or a subject", () => {
    const VERBS = ["يوجد", "يتوقف", "كسبه", "حجزها"];
    const wrong = KEYS.flatMap((key) =>
      [...MESSAGES[key].ar.matchAll(/(\S*)(\s?)\{(?:player|operator)(?:Many|Cap)\}/g)]
        .filter(([, before = "", space]) => {
          const label = before === "" || /[:،.·»]$/.test(before);
          return space === "" ? before !== "" : !label && !VERBS.includes(before);
        })
        .map(([found]) => `${key}: ${found}`),
    );
    expect(wrong).toEqual([]);
  });
});
