import {
  DEFAULT_TERMS,
  EXPEDITION,
  MESSAGES,
  NO_OVERRIDES,
  createTranslator,
  termFor,
  wordParams,
  type EventTerms,
  type Language,
  type MessageKey,
} from "@questify/shared";

/**
 * The saved language choice: a preference only, readable by scripts, sent on same-site navigation. The `__Host-` prefix
 * makes a browser accept it only from this host, over https, with `Path=/` and no `Domain` (ASVS V3.3.1, V3.3.3).
 */
export const LANGUAGE_COOKIE = "__Host-qs_lang";

/** The name before the prefix; still read, so a choice saved earlier survives, and removed once the new cookie is set. */
export const LEGACY_LANGUAGE_COOKIE = "qs_lang";

export const LANGUAGE_NAMES: Readonly<Record<Language, string>> = { ar: "العربية", en: "English" };

/** The request header the proxy sets to the address's language, for the pages that are given no route params. */
export const LANGUAGE_HEADER = "x-language";

export function isLanguage(value: unknown): value is Language {
  return value === "ar" || value === "en";
}

/** An address without its language: `/en/console/tickets` is `/console/tickets`, `/en` is the empty string. */
export function pathAfterLanguage(pathname: string): string {
  return pathname.replace(/^\/(?:ar|en)(?=\/|$)/, "");
}

export function otherLanguage(language: Language): Language {
  return language === "ar" ? "en" : "ar";
}

export function directionOf(language: Language): "rtl" | "ltr" {
  return language === "ar" ? "rtl" : "ltr";
}

/**
 * The language for a visit to `/`: the saved choice, else the first Arabic or English entry in the browser's
 * `Accept-Language` by preference, else English (the same rule as the app, FR-1743).
 */
export function negotiateLanguage(
  saved: string | undefined,
  acceptLanguage: string | null,
): Language {
  if (isLanguage(saved)) {
    return saved;
  }
  const ranked = (acceptLanguage ?? "")
    .split(",")
    .map((entry, index) => {
      const [tag = "", ...parameters] = entry.trim().split(";");
      const quality = parameters
        .map((parameter) => /^\s*q=([0-9.]+)\s*$/.exec(parameter)?.[1])
        .find((value) => value !== undefined);
      return { code: tag.split("-")[0]?.toLowerCase(), quality: Number(quality ?? "1"), index };
    })
    .filter((entry) => entry.quality > 0)
    .toSorted((a, b) => b.quality - a.quality || a.index - b.index);
  return ranked.map((entry) => entry.code).find(isLanguage) ?? "en";
}

/** The `Set-Cookie` value that remembers a language for a year. */
export function languageCookie(language: Language): string {
  return `${LANGUAGE_COOKIE}=${language}; Path=/; Max-Age=31536000; SameSite=Lax; Secure`;
}

/** The `Set-Cookie` value that removes the cookie saved under the name before the prefix. */
export function legacyLanguageCookieRemoval(): string {
  return `${LEGACY_LANGUAGE_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax; Secure`;
}

/** What a request's cookies can be asked: the shape of Next's `request.cookies`. */
export type CookieReader = Readonly<{ get: (name: string) => { value: string } | undefined }>;

/** The saved language choice: the prefixed cookie, else the one saved under the old name, ignoring a value that is no language. */
export function savedLanguage(cookies: CookieReader): Language | undefined {
  return [cookies.get(LANGUAGE_COOKIE)?.value, cookies.get(LEGACY_LANGUAGE_COOKIE)?.value].find(
    isLanguage,
  );
}

/**
 * The `Set-Cookie` values a page shown in `language` needs: the prefixed cookie when it is missing or holds another
 * language, and the removal of the cookie under the old name when the browser still sends one.
 */
export function languageCookieUpdates(cookies: CookieReader, language: Language): string[] {
  const updates: string[] = [];
  if (cookies.get(LANGUAGE_COOKIE)?.value !== language) {
    updates.push(languageCookie(language));
  }
  if (cookies.get(LEGACY_LANGUAGE_COOKIE) !== undefined) {
    updates.push(legacyLanguageCookieRemoval());
  }
  return updates;
}

/**
 * Wraps left-to-right text (an email, a code) placed inside a sentence in Unicode isolation marks, so it keeps its own
 * order inside Arabic text and does not reorder the words around it.
 */
const FIRST_STRONG_ISOLATE = String.fromCodePoint(0x2068);
const POP_DIRECTIONAL_ISOLATE = String.fromCodePoint(0x2069);

export function isolate(text: string): string {
  return `${FIRST_STRONG_ISOLATE}${text}${POP_DIRECTIONAL_ISOLATE}`;
}

export type Translate = (
  key: MessageKey,
  params?: Readonly<Record<string, string | number>>,
) => string;

const translate = createTranslator(MESSAGES, NO_OVERRIDES);

function buildTranslator(language: Language, words: Readonly<Record<string, string>>): Translate {
  return (key, params) => {
    const text = translate(key, language, { ...words, ...params });
    // Replace the brand only in fixed headings. Names supplied by organizers must survive verbatim.
    return key === "staff.dashboard" || key === "console.title"
      ? text.replace("Questify", () => EXPEDITION.name)
      : text;
  };
}

/** The words an event may choose, as placeholders: its nouns, and what its points are called when a text counts none. */
export const wordsFor = (
  terms: EventTerms,
  language: Language,
): Readonly<Record<string, string>> => ({
  ...wordParams(terms, language),
  currency: termFor(terms.currency, language),
});

/**
 * One translator per language and set of words, built once: panels list `t` in their hook dependencies, and a new
 * function on every render re-ran their loads in an endless loop (thousands of requests a minute). The key is the
 * words themselves, so two reads of the same event's terms (a new object each time) still give the same function.
 * Questify's own words are never evicted; an event's are kept for the last few events a server or browser has shown.
 */
const DEFAULT_WORDS: Readonly<Record<Language, string>> = {
  ar: JSON.stringify(wordsFor(DEFAULT_TERMS, "ar")),
  en: JSON.stringify(wordsFor(DEFAULT_TERMS, "en")),
};
const DEFAULT_TRANSLATORS: Readonly<Record<Language, Translate>> = {
  ar: buildTranslator("ar", wordsFor(DEFAULT_TERMS, "ar")),
  en: buildTranslator("en", wordsFor(DEFAULT_TERMS, "en")),
};
const EVENT_TRANSLATORS = new Map<string, Translate>();
const WORDS_OF = new WeakMap<EventTerms, Partial<Record<Language, WordsKey>>>();

type WordsKey = Readonly<{ words: Readonly<Record<string, string>>; key: string }>;

/** The placeholders of a terms object and their text, worked out once per object and language. */
function wordsOf(language: Language, terms: EventTerms): WordsKey {
  const known = WORDS_OF.get(terms)?.[language];
  if (known !== undefined) {
    return known;
  }
  const words = wordsFor(terms, language);
  const made = { words, key: JSON.stringify(words) };
  WORDS_OF.set(terms, { ...WORDS_OF.get(terms), [language]: made });
  return made;
}
const MAX_EVENT_TRANSLATORS = 32;

/**
 * The shipped texts in one language (translation-store overrides join with the first organizer screens). A text that
 * names the quest, category, player or points word shows Questify's own unless `terms` are given: an event's pages get them
 * from `TermsScope` (FR-942), the Event words preview passes its draft. The same arguments always give the same
 * function, so it is safe in hook dependencies.
 */
export function translatorFor(language: Language, terms: EventTerms = DEFAULT_TERMS): Translate {
  const { words, key } = wordsOf(language, terms);
  if (key === DEFAULT_WORDS[language]) {
    return DEFAULT_TRANSLATORS[language];
  }
  const cacheKey = `${language}:${key}`;
  const known = EVENT_TRANSLATORS.get(cacheKey);
  if (known !== undefined) {
    // Least recently used goes first: a hit moves to the end.
    EVENT_TRANSLATORS.delete(cacheKey);
    EVENT_TRANSLATORS.set(cacheKey, known);
    return known;
  }
  if (EVENT_TRANSLATORS.size >= MAX_EVENT_TRANSLATORS) {
    const oldest = EVENT_TRANSLATORS.keys().next().value;
    if (oldest !== undefined) {
      EVENT_TRANSLATORS.delete(oldest);
    }
  }
  const built = buildTranslator(language, words);
  EVENT_TRANSLATORS.set(cacheKey, built);
  return built;
}
