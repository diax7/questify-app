import type { Language } from "@questify/shared";

const LOCALES: Readonly<Record<Language, string>> = {
  ar: "ar-u-ca-gregory-nu-latn",
  en: "en-GB",
};

export type Leaf = Readonly<{ days: string; month: string }>;

type Days = Readonly<{ startsAt: string | null; endsAt: string | null; timezone: string }>;

/**
 * The days an event runs, as the leaf of a calendar shows them: "24" or "2–4" over the month. One that goes on into
 * another month shows the day it begins. Null for an event without dates.
 */
export function leafOf({ startsAt, endsAt, timezone }: Days, language: Language): Leaf | null {
  if (startsAt === null) return null;
  const part = (at: string, which: "day" | "month") =>
    new Intl.DateTimeFormat(LOCALES[language], {
      timeZone: timezone,
      ...(which === "day" ? { day: "numeric" } : { month: "short" }),
    }).format(new Date(at));
  const [first, month] = [part(startsAt, "day"), part(startsAt, "month")];
  const last = endsAt === null || part(endsAt, "month") !== month ? first : part(endsAt, "day");
  return { days: last === first ? first : `${first}–${last}`, month };
}
