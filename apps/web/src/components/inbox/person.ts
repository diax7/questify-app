import type { Language } from "@questify/shared";
import { translatorFor } from "#src/lib/language.ts";
import { handleIn } from "#src/lib/players.ts";
import type { MenuItems } from "#src/ui/Menu.tsx";

/** Where the Players page opens somebody. `pages` is the address of the event's pages. */
export const personHref = (pages: string, enrollmentId: string): string =>
  `${pages}/players?edit=${enrollmentId}`;

/** The menu line that opens whoever sent something; none for a deleted account. */
export function personItem(
  language: Language,
  pages: string,
  sender: Readonly<{ enrollmentId: string | null; username: string | null }>,
): MenuItems[number] {
  return sender.enrollmentId !== null && sender.username !== null
    ? {
        label: translatorFor(language)("liveOps.openPerson", {
          name: handleIn(sender.username, language),
        }),
        icon: "user",
        href: personHref(pages, sender.enrollmentId),
      }
    : null;
}
