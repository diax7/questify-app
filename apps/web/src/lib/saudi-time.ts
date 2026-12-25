import { eventDayOf, formatEventTime, formatLocalDate, type Language } from "@questify/shared";

/** Questify's own pages enter and show every time in Saudi time (Asia/Riyadh, no daylight saving; T-403 plan). */
export const SAUDI_ZONE = "Asia/Riyadh";

/** A moment as every page of Questify shows one: weekday, date and 24-hour time, in Saudi time and saying so (CP21). */
export const clockOf = (iso: string, language: Language): string =>
  formatEventTime(new Date(iso), SAUDI_ZONE, language);

/** A day as a fact beside other facts, where the hour says nothing: "24 Dec 2026", in Saudi time. */
export const dayOf = (iso: string, language: Language): string =>
  formatLocalDate(eventDayOf(new Date(iso), SAUDI_ZONE, 0), language);
