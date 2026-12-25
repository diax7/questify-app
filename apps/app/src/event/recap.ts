import type { EventRecap, Language } from "@questify/shared";
import type { Home } from "#src/event/home-api.ts";
import { textIn } from "#src/i18n/text.ts";
import type { Translate } from "#src/i18n/words.ts";

/** Whether Home offers the player's story: an active member once the event has ended, never a rehearsal account. */
export function recapOffered(home: Pick<Home, "event" | "standing">): boolean {
  const ended = home.event.statusNow === "ended" || home.event.statusNow === "archived";
  return ended && home.standing.status === "active" && !home.event.rehearsal;
}

/** The one fixed line a text share sends when the picture cannot be made: no link, no number (ADR-339). */
export const recapShareText = (recap: EventRecap, language: Language, t: Translate): string =>
  t("recap.shareText", { event: textIn(recap.event.name, language) });
