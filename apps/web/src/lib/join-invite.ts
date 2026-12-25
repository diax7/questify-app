import { formatEventTime, joinLink, type Language } from "@questify/shared";
import { nameFor, type EventView } from "#src/lib/events.ts";
import { textIn } from "#src/lib/invitation-landing.ts";

/**
 * The event's invitation in one language: what it says, and where it leads. `origin` is the address this server shares
 * its links under (`eventLink`): the public one everywhere but in a demonstration on one machine.
 */
export function inviteIn(
  event: Pick<
    EventView,
    "name" | "venue" | "joinCode" | "joinMethods" | "startsAt" | "timezone" | "statusNow"
  >,
  spoken: Language,
  origin: string,
) {
  const { joinCode, joinMethods, venue, startsAt, timezone, statusNow } = event;
  return {
    spoken,
    link: new URL(new URL(joinLink(joinCode, spoken)).pathname, origin).href,
    name: nameFor(event, spoken),
    /** Where, and when it starts: what a chat shows under the name (FR-116). */
    about: [textIn(venue, spoken), formatEventTime(new Date(startsAt), timezone, spoken)]
      .filter((part) => part !== "")
      .join(" · "),
    /** The code to type, where people may join by typing it. */
    code: joinMethods.includes("code") ? joinCode : null,
    byLink: joinMethods.includes("link"),
    byQr: joinMethods.includes("qr"),
    /** Whether the link and the code open the event already: a draft's do once Questify has activated it. */
    opens: statusNow !== "draft",
  };
}

export type Invite = ReturnType<typeof inviteIn>;
