import { parseJoinLink, toWesternDigits, type Language } from "@questify/shared";

/** The longest text the address of an event takes from the field; a code has at most 12 characters. */
const MOST = 64;

/**
 * Where a typed code leads: the event's page, which also says when there is no such event. Takes a code in any case, with
 * spaces around or in it and with an Arabic keyboard's digits, or an event's whole link. Null when nothing was typed.
 */
export function eventPathOf(typed: string, language: Language): string | null {
  const text = toWesternDigits(typed).trim();
  const code = parseJoinLink(text) ?? text.replaceAll(/\s/gu, "").toUpperCase().slice(0, MOST);
  return code === "" ? null : `/${language}/e/${encodeURIComponent(code)}`;
}
