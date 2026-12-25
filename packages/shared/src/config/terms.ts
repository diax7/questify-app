import type { Language } from "#src/i18n/digits";

/** The five currency images an organizer picks from (FR-405); there is no upload. */
export const CURRENCY_ICONS = ["coin", "crownCoin", "gem", "leaf", "star"] as const;
export type CurrencyIcon = (typeof CURRENCY_ICONS)[number];

export const TERM_MAX = 30;

/** One word in one language: its singular and its plural. */
export type WordForms = Readonly<{ one: string; many: string }>;
export type Word = Readonly<Record<Language, WordForms>>;

/** The words an event renames (FR-404, FR-940), always complete: a word the event did not set is the default. */
export type EventTerms = Readonly<{
  currency: Word & Readonly<{ icon: CurrencyIcon }>;
  player: Word;
  operator: Word;
  quest: Word;
  category: Word;
}>;

/** Questify's own words, used outside an event and for every word an event leaves unset. */
export const DEFAULT_TERMS: EventTerms = {
  currency: {
    icon: "coin",
    ar: { one: "نقطة", many: "نقاط" },
    en: { one: "point", many: "points" },
  },
  player: { ar: { one: "لاعب", many: "لاعبون" }, en: { one: "player", many: "players" } },
  operator: {
    ar: { one: "مشغّل", many: "مشغّلون" },
    en: { one: "operator", many: "operators" },
  },
  quest: { ar: { one: "مهمة", many: "مهام" }, en: { one: "quest", many: "quests" } },
  category: { ar: { one: "فئة", many: "فئات" }, en: { one: "category", many: "categories" } },
};

/**
 * The form of a word to show. Arabic never counts a renamed noun (ADR-058: it is a label, «نقاط: 1»), so it is always
 * the plural. In English, beside a count it is the singular for exactly 1 and the plural otherwise, as typed ("+1 gem");
 * with no count it is a label or heading, the plural with a capital ("Gems: 120").
 */
export function termFor(term: Word, language: Language, count?: number): string {
  if (language === "ar") {
    return term.ar.many;
  }
  if (count === undefined) {
    return term.en.many.charAt(0).toUpperCase() + term.en.many.slice(1);
  }
  return count === 1 ? term.en.one : term.en.many;
}

const capitalized = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * One word in Arabic letters that can take «ال»: it has no article yet, and neither tanween («نوادٍ») nor «our»
 * («ضيوفنا») at its end, which no word has together with the article.
 */
const TAKES_ARTICLE = /^(?!ال)[\u0621-\u064A\u064E-\u0652]+(?<!نا)$/;

/**
 * An Arabic word as a name of its own: «مهام» is «المهام» on a tab, beside «الإعلانات» and «الرئيسية». A phrase of two
 * words («رواد الفضاء») and a word that already has the article stay as the organizer typed them.
 */
const withArticle = (many: string): string => (TAKES_ARTICLE.test(many) ? `ال${many}` : many);

/**
 * The event's quest, category, player and operator words as message placeholders (FR-941, FR-942), in the forms a text
 * needs: `{questOne}` and `{questMany}` as typed, `{questOneCap}` and `{questCap}` with a capital for the start of a line,
 * `{questHeading}` for the name of a page, a tab, a menu entry or a section, and the same five for `category`, `player`
 * and `operator`. How a text may use one (ADR-058):
 *
 * - English: never "a" or "an" before the word ("a operator", "an host"); say "the", "any", the plural, or no noun.
 * - Arabic: no article, agreement or count. The word stands before a colon or as the subject. The quest and category
 *   words may also follow a verb or a preposition as an indefinite noun; the player and operator words may not, because
 *   their plural shows its case («لاعبون» would have to become «لاعبين»). `{playerOne}` stands after لكل. Only as a name
 *   that stands alone has the word its article: `{playerHeading}` is «اللاعبون» ({@link withArticle}).
 * - A sentence that cannot carry the word is written without the noun. That is often the shorter text.
 */
export function wordParams(
  terms: EventTerms,
  language: Language,
): Readonly<Record<string, string>> {
  const params: Record<string, string> = {};
  for (const [name, term] of [
    ["quest", terms.quest],
    ["category", terms.category],
    ["player", terms.player],
    ["operator", terms.operator],
  ] as const) {
    const { one, many } = term[language];
    params[`${name}One`] = one;
    params[`${name}Many`] = many;
    params[`${name}OneCap`] = capitalized(one);
    params[`${name}Cap`] = capitalized(many);
    params[`${name}Heading`] = language === "ar" ? withArticle(many) : capitalized(many);
  }
  return params;
}
