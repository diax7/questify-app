import type { Language } from "@questify/shared";

const UNITS: ReadonlyArray<readonly [Intl.RelativeTimeFormatUnit, number]> = [
  ["day", 1440],
  ["hour", 60],
  ["minute", 1],
];

/**
 * How long ago, in the person's language with Western digits ("12 minutes ago", «قبل 12 دقيقة»): the browser's own
 * plural rules, so the Arabic noun agrees with the number. "Now" under a minute.
 */
export function agoText(minutes: number, language: Language): string {
  const format = new Intl.RelativeTimeFormat(`${language}-u-nu-latn`, {
    numeric: "auto",
    style: "long",
  });
  const unit = UNITS.find(([, span]) => minutes >= span);
  return unit === undefined
    ? format.format(0, "second")
    : format.format(-Math.floor(minutes / unit[1]), unit[0]);
}

/** Whole minutes since a moment. A clock that runs behind the server's never makes it a moment to come. */
export const minutesSince = (iso: string, now: number): number =>
  Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000));
