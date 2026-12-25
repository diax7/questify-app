import {
  createTranslator,
  DEFAULT_TERMS,
  MESSAGES,
  wordParams,
  type Language,
  type MessageKey,
} from "@questify/shared";

/** The name of the organizer the run signs up (layout-fill.ts), which the console's cards show beside its events. */
export const LAYOUT_ORGANIZER = "Najd Layout Co";

/** What a page needs to know to build its address: what the run created. */
export type LayoutIds = Readonly<{
  organizerId: string;
  eventId: string;
  /** The event's join code, for its public page. */
  joinCode: string;
  /** A help request an event team escalated to Questify, for the console's ticket page. */
  ticketId: string;
  /** An invitation request for the event, for the console's request page. */
  campaignId: string;
  /** A player of the event, for the console's player record (T-704). */
  playerId: string;
}>;

export type LayoutPage = Readonly<{
  /** A short file-safe name, used for the screenshot; unique across `LAYOUT_PAGES` and `PUBLIC_PAGES` (layout.spec.ts checks). */
  name: string;
  /** The path after the language, e.g. `/organizers/{id}/events`. */
  path: (ids: LayoutIds) => string;
  /** Text the finished page shows in its main area (the shell paints its labels at once), so the check waits for the data. */
  ready: Readonly<{ en: string; ar: string }>;
  /** `draft` pages are read while the event is a draft, the rest after the run has filled and started it. */
  phase?: "draft";
  /** On a phone it opens with a sheet over it (the live phone), which goes before the menu under it can be opened. */
  sheet?: true;
  /** The selector of the sheets on it that are there to be printed, whose text has the sizes of paper. */
  paper?: string;
}>;

/** A page anyone can open: it needs nothing the run created. */
export type PublicPage = Readonly<{ name: string; path: string; ready: LayoutPage["ready"] }>;

export const event = (ids: LayoutIds): string =>
  `/organizers/${ids.organizerId}/events/${ids.eventId}`;
export const organizer = (ids: LayoutIds): string => `/organizers/${ids.organizerId}`;

const translate = createTranslator(MESSAGES);
const words = (key: MessageKey, language: Language): string =>
  translate(key, language, wordParams(DEFAULT_TERMS, language));

/**
 * The words of a catalog text (a page title, or a label that shows once its data is in), so the check reads what the page
 * really says: players and quests by the names an event starts with.
 */
export const titled = (key: MessageKey): LayoutPage["ready"] => ({
  en: words(key, "en"),
  ar: words(key, "ar"),
});

/** An event page opened by its folder name, waiting for its title. */
export const eventPage = (name: string, key: MessageKey): LayoutPage => ({
  name,
  path: (ids) => `${event(ids)}/${name}`,
  ready: titled(key),
});

/** A catalog text followed by a number, as the pages write a count line ("Needed: 3"): the whole text of one element. */
export const counted = (key: MessageKey): LayoutPage["ready"] => ({
  en: `${MESSAGES[key].en}: {count}`,
  ar: `${MESSAGES[key].ar}: {count}`,
});

/**
 * A console page opened by its folder name, waiting for `loaded`: a text that shows only once its data is in. The title
 * paints at once, so it is the wait only for a page that loads nothing.
 */
export const consolePage = (
  name: string,
  key: MessageKey,
  loaded: LayoutPage["ready"] = titled(key),
): LayoutPage => ({
  name: `console-${name}`,
  path: () => `/console/${name}`,
  ready: loaded,
});
