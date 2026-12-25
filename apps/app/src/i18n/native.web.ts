// First: it gives the organizer's live phone the storage this file reads as soon as it loads.
import { preview } from "#src/preview/start.ts";
import { DIRECTION_KEY, LANGUAGE_KEY } from "#src/i18n/preference.ts";
import { getLocales } from "expo-localization";
import type { Language } from "@questify/shared";
import type { DeviceLocale } from "#src/i18n/language.ts";
import { isRtl, isLanguage, languageFromDevice } from "#src/i18n/language.ts";
import { browser } from "#src/platform/browser.ts";

function joinLanguage() {
  const location = browser().location;
  const entry = new URLSearchParams(location?.search).get("lang");
  return location?.pathname?.startsWith("/play/join/") && isLanguage(entry) ? entry : null;
}

/**
 * Layout direction in the browser (T-803). react-native-web does not honour `I18nManager`, so the direction lives on
 * `<html dir lang>`, which a page load forgets: the last chosen language is kept (a language code, no personal data) and
 * put back on `<html>` as soon as this file loads, before the first screen draws. The first time it is the browser's own
 * language, the one that `decideBoot` will choose too: otherwise every Arabic player's first visit would start twice.
 */
const readStored = (): Language => {
  try {
    const { localStorage } = browser();
    const entry = joinLanguage();
    if (entry && localStorage && !localStorage.getItem(LANGUAGE_KEY)) {
      localStorage.setItem(LANGUAGE_KEY, entry);
      localStorage.setItem(DIRECTION_KEY, entry);
      return entry;
    }
    const kept = localStorage?.getItem(DIRECTION_KEY);
    return isLanguage(kept) ? kept : languageFromDevice(getLocales());
  } catch {
    return languageFromDevice(getLocales());
  }
};

/** Sets `dir` and `lang` on `<html>`: Arabic is right to left, English left to right. */
export function setDocumentDirection(language: Language, doc = browser().document): void {
  if (doc !== undefined) {
    doc.documentElement.dir = isRtl(language) ? "rtl" : "ltr";
    doc.documentElement.lang = language;
  }
}

setDocumentDirection(readStored());

/** The phone's languages, most preferred first (`expo-localization` reads `navigator.languages`). */
export function deviceLocales(): readonly DeviceLocale[] {
  return getLocales();
}

/** The direction the page started with. */
export function layoutIsRtl(): boolean {
  return browser().document?.documentElement.dir === "rtl";
}

/** Remembers the language, so the next page load starts with its `dir` and `lang`, and sets them now. */
export function applyDirectionForNextLaunch(language: Language): void {
  try {
    browser().localStorage?.setItem(DIRECTION_KEY, language);
  } catch {
    // Storage may be blocked (a private window): the page still takes the direction below until it reloads.
  }
  setDocumentDirection(language);
}

/**
 * A page reload is the browser's restart (ADR-101): the whole page then draws in the new direction. The live phone forgets
 * with its page, so there the dashboard is told, and starts it again in the language just chosen.
 */
export function restartApp(): Promise<void> {
  if (preview === undefined) browser().location?.reload();
  else preview.say({ type: "language", language: readStored() });
  // The page is going away; never settle, so nothing runs after the reload has begun.
  return new Promise<void>(() => undefined);
}
