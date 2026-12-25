import type { Language } from "@questify/shared";

/** "N minutes" after "لمدة": one and two have their own forms; the noun is plural from 3 to 10, singular from 11. */
export function minutesAr(count: number): string {
  if (count === 1) {
    return "دقيقة واحدة";
  }
  if (count === 2) {
    return "دقيقتين";
  }
  return count >= 3 && count <= 10 ? `${count} دقائق` : `${count} دقيقة`;
}

/** A moment in Riyadh as its line's language writes it: Gregorian, Western digits (ADR-018). The sentence names the zone. */
export const riyadhTime = (at: Date, language: Language): string =>
  new Intl.DateTimeFormat(language === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB", {
    timeZone: "Asia/Riyadh",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(at);
