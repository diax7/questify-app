import { formatNumber, type Language, type MessageKey } from "@questify/shared";

/** How long something has waited, in the largest unit that fits: "12 min", "3 h", "2 d". */
export type Age = Readonly<{ unit: "crew.minutes" | "crew.hours" | "crew.days"; count: number }>;

/** Null for a time that cannot be read. What came a moment ago has waited one minute: nothing waits for "0 min". */
export function ageOf(since: string, now: number): Age | null {
  const at = Date.parse(since);
  if (Number.isNaN(at)) return null;
  const minutes = Math.max(1, Math.floor((now - at) / 60_000));
  if (minutes < 60) return { unit: "crew.minutes", count: minutes };
  const hours = Math.floor(minutes / 60);
  return hours < 24
    ? { unit: "crew.hours", count: hours }
    : { unit: "crew.days", count: Math.floor(hours / 24) };
}

/** The same in words, for the end of a row; empty for a time that cannot be read. */
export function ageWords(
  since: string,
  t: (key: MessageKey, params: Readonly<Record<string, string>>) => string,
  language: Language,
): string {
  const age = ageOf(since, Date.now());
  return age === null ? "" : t(age.unit, { count: formatNumber(age.count, language) });
}
