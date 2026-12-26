import {
  APP_MESSAGES,
  MATRIX_MAX_LIMIT,
  MESSAGES,
  isLockedText,
  matrixSchema,
  savedRowSchema,
  shownText,
  toWesternDigits,
  validateTranslation,
  type Language,
  type Matrix,
  type MatrixRow,
} from "@questify/shared";

export const TRANSLATIONS_API = "/v1/admin/translations";

/** The longest text the server takes. */
export const TEXT_LIMIT = 1000;

const LANGUAGES = ["en", "ar"] as const satisfies readonly Language[];

/** The API path of the texts an admin changed, from the one at `from` on: as many as an answer holds. */
export const changedPath = (from: number): string =>
  `${TRANSLATIONS_API}?show=changed&offset=${from}&limit=${MATRIX_MAX_LIMIT}`;

/** The API path of one text as it is by now: a search for its key, which is always among the first that it finds. */
export const nowPath = (key: string): string =>
  `${TRANSLATIONS_API}?q=${encodeURIComponent(key)}&show=all&limit=${MATRIX_MAX_LIMIT}`;

/** The API path of one key. A key is dotted words, so it needs no escaping, but it is escaped all the same. */
export const keyPath = (key: string): string => `${TRANSLATIONS_API}/${encodeURIComponent(key)}`;

/** The matrix page; undefined when the answer is not the expected shape (a changed API shows the error state). */
export function readMatrix(body: unknown): Matrix | undefined {
  const parsed = matrixSchema.safeParse(body);
  return parsed.success ? parsed.data : undefined;
}

/** The row a save or a revert answers with; undefined when the answer is not the expected shape. */
export function readSavedRow(body: unknown): MatrixRow | undefined {
  const parsed = savedRowSchema.safeParse(body);
  return parsed.success ? parsed.data.row : undefined;
}

/** What the boxes hold while an admin types: the text of each language, or null for one that takes the original again. */
export type RowDraft = Readonly<Record<Language, string | null>>;

/** What is sent for a text: the languages that change, blank for a return to the shipped text. */
export type RowBody = Readonly<Partial<Record<Language, string>>>;

/** The draft that starts an edit: the text players see now. */
export const draftOf = (row: MatrixRow): RowDraft => ({
  ar: shownText(row, "ar"),
  en: shownText(row, "en"),
});

/** A typed text as it would be stored: trimmed, Arabic-Indic digits written 0-9. */
const normalised = (text: string): string => toWesternDigits(text.trim());

/** The text a language of the draft asks for: an empty box stands for the original, as null does. */
const wanted = (draft: RowDraft, language: Language): string => normalised(draft[language] ?? "");

/**
 * Whether a language of the draft would change what is kept. The original is asked for only where something else is
 * stored, also a text nobody reads any more; a typed text has to differ from the one players see now.
 */
const isEdited = (row: MatrixRow, draft: RowDraft, language: Language): boolean => {
  const text = wanted(draft, language);
  return text === "" ? row.stored[language] !== null : text !== shownText(row, language);
};

/** The languages a save of the draft would change. */
export const editedIn = (row: MatrixRow, draft: RowDraft): readonly Language[] =>
  LANGUAGES.filter((language) => isEdited(row, draft, language));

/** The languages the draft may not be saved with: a changed text that lacks a placeholder, adds one or is too long. */
export const wrongIn = (row: MatrixRow, draft: RowDraft): readonly Language[] =>
  editedIn(row, draft).filter((language) => {
    const text = wanted(draft, language);
    return text !== "" && !validateTranslation(MESSAGES, row.key, language, text).ok;
  });

/**
 * The body of a save: only the languages that changed. A text that is blank, or the same as the shipped text, is sent
 * blank, which returns the language to the shipped text instead of storing a copy of it.
 */
export function bodyOf(row: MatrixRow, draft: RowDraft): RowBody {
  const body: Partial<Record<Language, string>> = {};
  for (const language of editedIn(row, draft)) {
    const text = wanted(draft, language);
    body[language] = text === row.shipped[language] ? "" : text;
  }
  return body;
}

/** Whether the key holds a change in either language, so it can be reverted. */
export const isChanged = (row: MatrixRow): boolean =>
  row.stored.ar !== null || row.stored.en !== null;

/** The only page texts whose change is read: the guided setup lays it over its own words (T-605). */
const GUIDED_SETUP = /^(?:wizard\.|setup\.(?!finished$))/;

/**
 * Texts the app carries for what it shares with the pages, but draws on none of its screens: how their keys begin, or the
 * key of one that shared code only names for a page or as a word of its own. A text that
 * nothing names is deleted (`unread-texts.test.ts`).
 */
export const PAGES_ONLY = [
  "activation.rejected",
  "analytics.",
  "branding.",
  "cheers.minutesOption.",
  "exports.",
  "features.loadFailed",
  "layout.",
  "liveOps.",
  "operators.none",
  "player.deleted",
  "questifyHome.block.",
  "rewards.none",
  "setup.finished",
  "surveyResults.",
] as const;

/**
 * Texts that reach a phone written out already, from the shipped words: what a push says, the lines of an event's rules,
 * what the card before joining tells, and the name of a question on it. The app names the rest of their areas itself.
 */
const READY_WRITTEN =
  /^(?:push\.(?!explain\.|channel\.)|rules\.(?!title$|organizerText$)|joinField\.|joinCard\.(?:title|username|progress|handovers|answers|name[A-Z]))/;

const startsWithOneOf = (key: string, starts: readonly string[]): boolean =>
  starts.some((start) => key.startsWith(start));

/**
 * Whether no screen would show a change to this text (Q-380): the app is built without it or draws it nowhere, and no
 * page but the guided setup reads what an admin changed.
 */
export const notOnPhone = (key: string): boolean =>
  (!Object.hasOwn(APP_MESSAGES, key) || startsWithOneOf(key, PAGES_ONLY)) &&
  !GUIDED_SETUP.test(key);

/** What keeps a text as it was shipped, or null when it can be changed: then players read the change. */
export function barOf(key: string): "locked" | "notOnPhone" | null {
  if (isLockedText(key) || READY_WRITTEN.test(key)) {
    return "locked";
  }
  return notOnPhone(key) ? "notOnPhone" : null;
}

/** Whether an admin's text is the one people read, in one language. */
export const inUse = (row: MatrixRow, language: Language): boolean =>
  row.stored[language] !== null && !row.stale[language] && barOf(row.key) === null;

/** The text people read in one language. */
export const readNow = (row: MatrixRow, language: Language): string =>
  inUse(row, language) ? shownText(row, language) : row.shipped[language];

/** When people read what a save of the draft changes. */
export type Reach = "phones" | "page" | "nobody";

/**
 * An app that is open asks for changed texts twice a minute, the guided setup reads them when it is opened. A saved text
 * that nobody reads can go without anybody seeing a change.
 */
export function reachOf(row: MatrixRow, draft: RowDraft): Reach {
  const seen = editedIn(row, draft).some(
    (language) => (wanted(draft, language) || row.shipped[language]) !== readNow(row, language),
  );
  if (!seen) {
    return "nobody";
  }
  return GUIDED_SETUP.test(row.key) ? "page" : "phones";
}

/** What is stored of a text in the languages that a change sends: that is looked at again right before it goes. */
export const storedIn =
  (key: string, sent: RowBody) =>
  (rows: readonly MatrixRow[]): unknown =>
    rows
      .filter((row) => row.key === key)
      .map(({ stored }) =>
        LANGUAGES.filter((language) => sent[language] !== undefined).map((code) => stored[code]),
      );

/** The body that returns every changed language of a key to the shipped text. */
export function revertBody(row: MatrixRow): RowBody {
  const body: Partial<Record<Language, string>> = {};
  for (const language of LANGUAGES) {
    if (row.stored[language] !== null) {
      body[language] = "";
    }
  }
  return body;
}

/** Whether two bodies ask for the same: then one after the other changes nothing. */
export const isSameBody = (one: RowBody, other: RowBody): boolean =>
  LANGUAGES.every((language) => one[language] === other[language]);

/** The body that puts back what the languages of `sent` held before it; a text the app could not use stays gone. */
export function undoBody(row: MatrixRow, sent: RowBody): RowBody {
  const body: Partial<Record<Language, string>> = {};
  for (const language of LANGUAGES) {
    if (sent[language] !== undefined) {
      body[language] = row.stale[language] ? "" : (row.stored[language] ?? "");
    }
  }
  return body;
}
