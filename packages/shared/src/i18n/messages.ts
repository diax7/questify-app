import { APP_MESSAGES } from "./app";
import type { Language } from "./digits";
import { PAGE_MESSAGES } from "./pages";

export type Messages = Readonly<Record<string, Readonly<Record<Language, string>>>>;

/**
 * Every text the app and the web show, in both languages. These are the shipped defaults: a screen uses them whenever the
 * translation store has no value for a key or cannot be reached (FR-1768). Add a key in the same change that uses it, with
 * both languages and the same {placeholders} in each: in `app.ts` when the app or the shared code names it, else in
 * `pages.ts`, or in the file of its area (`areas/`).
 */
export const MESSAGES = { ...APP_MESSAGES, ...PAGE_MESSAGES } as const satisfies Messages;

export type MessageKey = keyof typeof MESSAGES;
