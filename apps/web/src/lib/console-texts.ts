import {
  APP_MESSAGES,
  MESSAGES,
  buildMatrix,
  matrixRow,
  type MatrixRow,
  type MessageKey,
} from "@questify/shared";
import { isChanged, notOnPhone } from "#src/lib/console-translations.ts";
import { plainText, wordsTyped } from "#src/lib/find-text.ts";

/** Where people read a text. */
export const PLACES = ["app", "operator", "event", "dashboard"] as const;
export type Place = (typeof PLACES)[number];

export const PLACE_LABEL: Readonly<Record<Place, MessageKey>> = {
  app: "hq.translations.app",
  operator: "operator.mode",
  event: "hq.translations.event",
  dashboard: "console.numbers.group.staff",
};

/** The areas of the app's texts that belong to operator mode (`(event)/operator` and its parts). */
export const OPERATOR_AREAS: ReadonlySet<string> = new Set([
  "awards",
  "crew",
  "device",
  "devices",
  "door",
  "operator",
  "operators",
  "shift",
  "station",
  "submissions",
  "tags",
  "tickets",
]);

/** The areas of the pages somebody opens without the dashboard: an event's own pages, its screens and its kiosk. */
export const EVENT_AREAS: ReadonlySet<string> = new Set([
  "contact",
  "device",
  "emailChange",
  "emailStop",
  "eventPage",
  "faq",
  "invCampaignPage",
  "invitePage",
  "kiosk",
  "optOut",
  "pair",
  "scan",
  "screen",
  "surveyShared",
  "tag",
  "trail",
  "venue",
  "visit",
]);

/** A text the app draws is the app's, whatever other page has it too: there a change is seen. */
export function placeOf({ key, area }: Pick<MatrixRow, "key" | "area">): Place {
  if (Object.hasOwn(APP_MESSAGES, key) && !notOnPhone(key)) {
    return OPERATOR_AREAS.has(area) ? "operator" : "app";
  }
  return EVENT_AREAS.has(area) ? "event" : "dashboard";
}

/** What narrows the list beside the search. */
export type Show = "all" | "changed" | "oneLanguage";

/** Every text of the product in the order of its key, and the ones that stand in one language only. */
export type Texts = Readonly<{ rows: readonly MatrixRow[]; oneLanguage: ReadonlySet<string> }>;

let shipped: readonly MatrixRow[] | undefined;

/** The texts as they were shipped, made once: nothing about them changes while the page is open. */
const shippedRows = (): readonly MatrixRow[] =>
  (shipped ??= Object.keys(MESSAGES)
    .toSorted()
    .map((key) => matrixRow(MESSAGES, key)));

/** Every text, with what an admin changed laid over it. A change to a text the product no longer has is left out. */
export function textsWith(changed: readonly MatrixRow[]): Texts {
  const own = new Map(changed.map((row) => [row.key, row]));
  const stored = changed.map(({ key, stored: { ar, en } }) => ({ key, ar, en }));
  const lacking = (["missingAr", "missingEn"] as const).flatMap(
    (show) =>
      buildMatrix(MESSAGES, stored, { show, offset: 0, limit: Number.POSITIVE_INFINITY }).rows,
  );
  return {
    rows: shippedRows().map((row) => own.get(row.key) ?? row),
    oneLanguage: new Set(lacking.map(({ key }) => key)),
  };
}

const plain = new WeakMap<MatrixRow, readonly string[]>();

/** What a search looks through, as people type it: the key and the text in both languages, the changed one too. */
function lookedThrough(row: MatrixRow): readonly string[] {
  const known = plain.get(row);
  if (known !== undefined) {
    return known;
  }
  const texts = [
    row.key,
    ...[row.stored.ar, row.stored.en, row.shipped.ar, row.shipped.en].filter(
      (text) => text !== null,
    ),
  ].map(plainText);
  plain.set(row, texts);
  return texts;
}

/** How near a text is to what was typed: 0 is the text itself. Null when a word is missing. */
function nearness(
  texts: readonly string[],
  typed: string,
  words: readonly string[],
): number | null {
  if (!words.every((word) => texts.some((text) => text.includes(word)))) {
    return null;
  }
  const near = [
    (text: string) => text === typed,
    (text: string) => text.startsWith(typed),
    (text: string) => text.includes(typed),
  ].findIndex((is) => texts.some(is));
  return near === -1 ? 3 : near;
}

/** The rows that hold every word of the search: the text itself first, then the ones that start with it. */
export function searched(rows: readonly MatrixRow[], query: string): readonly MatrixRow[] {
  const words = wordsTyped(query);
  if (words.length === 0) {
    return rows;
  }
  const typed = plainText(query);
  return rows
    .map((row) => ({ row, near: nearness(lookedThrough(row), typed, words) }))
    .filter((found): found is { row: MatrixRow; near: number } => found.near !== null)
    .toSorted((one, other) => one.near - other.near)
    .map(({ row }) => row);
}

/** Whether a search (`wordsTyped`) found a text by what it is called: a word of it is in none of the wordings. */
export function isByKey(row: MatrixRow, words: readonly string[]): boolean {
  const [, ...wordings] = words.length === 0 ? [] : lookedThrough(row);
  return words.some((word) => !wordings.some((text) => text.includes(word)));
}

/** Reads the first texts a search will look through ahead of the first letter, so that letter is not a slow one. */
export const readAhead = (rows: readonly MatrixRow[]): void => rows.forEach(lookedThrough);

const passes = ({ oneLanguage }: Texts, row: MatrixRow, show: string): boolean =>
  (show !== "changed" || isChanged(row)) && (show !== "oneLanguage" || oneLanguage.has(row.key));

export type Listing = Readonly<{
  /** What the open place shows. */
  rows: readonly MatrixRow[];
  /** How many texts of each place pass the search and the filter. */
  places: Readonly<Record<Place, number>>;
  /** How many texts of the open place each filter would leave without the search. */
  shows: Readonly<Record<Exclude<Show, "all">, number>>;
}>;

/** The list as the page is narrowed. A filter nobody knows, from an old address, leaves everything. */
export function listingOf(
  texts: Texts,
  { place, show, query }: Readonly<{ place: Place; show: string; query: string }>,
): Listing {
  const found: Record<Place, MatrixRow[]> = { app: [], operator: [], event: [], dashboard: [] };
  for (const row of searched(texts.rows, query)) {
    if (passes(texts, row, show)) {
      found[placeOf(row)].push(row);
    }
  }
  const here = texts.rows.filter((row) => placeOf(row) === place);
  const left = (only: Show) => here.filter((row) => passes(texts, row, only)).length;
  return {
    rows: found[place],
    places: {
      app: found.app.length,
      operator: found.operator.length,
      event: found.event.length,
      dashboard: found.dashboard.length,
    },
    shows: { changed: left("changed"), oneLanguage: left("oneLanguage") },
  };
}

/** Where most of what somebody looks for is, when the open place has none of it; null when no place has. */
export function elsewhere(places: Listing["places"]): Place | null {
  const [most] = PLACES.toSorted((one, other) => places[other] - places[one]);
  return most === undefined || places[most] === 0 ? null : most;
}
