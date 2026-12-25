import { joinLink, type Language } from "@questify/shared";
import { webConfig } from "#src/lib/config.ts";

/**
 * The link of an event that people share. Only a private demonstration on this machine shares its own address; every
 * other page shares the public one.
 */
export function eventLink(code: string, language: Language): string {
  const { webOrigin, playerWebSession } = webConfig();
  const local = new URL(webOrigin).hostname === "localhost";
  if (local && playerWebSession && process.env["EXPEDITION_LOCAL_LINKS"] === "on") {
    return `${webOrigin}/${language}/e/${code}`;
  }
  return joinLink(code, language);
}
