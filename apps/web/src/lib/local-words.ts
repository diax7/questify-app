import { formatLocalDate, type Language } from "@questify/shared";

const FIELD_VALUE = /^([1-9]\d{3}-\d{2}-\d{2})(?:T(\d{2}:\d{2}))?/;

const LOCALES: Readonly<Record<Language, string>> = { ar: "ar-u-ca-gregory-nu-latn", en: "en-GB" };

/** The date in words, in two parts: the weekday with its comma, and the rest, for a place that may be too narrow for both. */
export type LocalWords = Readonly<{ weekday: string; date: string }>;

/**
 * What a date field holds, in words: "Fri, 25 Dec 2026 · 23:30", «الجمعة، 25 ديسمبر 2026 · 23:30», or the day alone.
 * The value is local to its event already, so no zone moves it. The sentence is put together here, since browsers and the
 * server do not agree on the comma after the weekday. Undefined while the field holds no whole day, and for a year that
 * starts with a zero: in words "25 Dec 26" would look right.
 */
export function localWords(value: string, language: Language): LocalWords | undefined {
  const [, day, time] = FIELD_VALUE.exec(value) ?? [];
  const at = new Date(`${day}T00:00:00Z`);
  if (day === undefined || Number.isNaN(at.getTime())) {
    return undefined;
  }
  const weekday = new Intl.DateTimeFormat(LOCALES[language], {
    timeZone: "UTC",
    weekday: "short",
  }).format(at);
  const date = formatLocalDate(day, language);
  return {
    weekday: `${weekday}${language === "ar" ? "،" : ","} `,
    date: time === undefined ? date : `${date} · ${time}`,
  };
}
