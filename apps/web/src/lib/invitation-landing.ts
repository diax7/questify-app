import { INVITATION_TOKEN, type InvitationOpen, type Language } from "@questify/shared";
import { isRecord } from "#src/lib/is-record.ts";
import { isText } from "#src/lib/is-text.ts";
import type { PostResult } from "#src/lib/post-json.ts";
import { waitIn } from "#src/lib/retry-after.ts";

/** The recipient's token in a page's fragment (`#` and the 22 characters), or undefined when there is none. */
export function tokenFromHash(hash: string): string | undefined {
  const token = hash.startsWith("#") ? hash.slice(1) : hash;
  return INVITATION_TOKEN.test(token) ? token : undefined;
}

export type Landing =
  | Readonly<{ kind: "reading" }>
  | Readonly<{ kind: "missing" }>
  | Readonly<{ kind: "ended" }>
  | Readonly<{ kind: "throttled"; wait: number | null }>
  | Readonly<{ kind: "unavailable" }>
  | Readonly<{ kind: "found"; event: InvitationOpen["event"] }>;

type OpenEvent = InvitationOpen["event"];

const isString = (value: unknown): boolean => typeof value === "string";
const isMoment = (value: unknown): boolean => value === null || isString(value);

/** Everything the answer says about the event, and nothing else: more would be about a player. */
const EVENT_PARTS: Readonly<Record<keyof OpenEvent, (value: unknown) => boolean>> = {
  id: isString,
  joinCode: isString,
  name: isText,
  venue: isText,
  kind: isString,
  timezone: isString,
  startsAt: isMoment,
  endsAt: isMoment,
  statusNow: isString,
};

/** The public event card in the open door's answer (`invitationOpenSchema`), read by hand: the page stays light. */
function openedEvent(body: unknown): OpenEvent | undefined {
  if (!isRecord(body) || Object.keys(body).join() !== "event") {
    return undefined;
  }
  const event = body["event"];
  const parts = Object.entries(EVENT_PARTS);
  return isRecord(event) &&
    Object.keys(event).length === parts.length &&
    parts.every(([part, fits]) => fits(event[part]))
    ? (event as OpenEvent)
    : undefined;
}

/**
 * What the open door's answer means for the page. Only the public event card is read: a 404 is a link that has ended
 * (unknown, removed after 90 days, or its event is over), a 400 a link that is not ours, a 429 too many tries.
 */
export function landingOf(result: PostResult): Landing {
  if (result.ok) {
    const event = openedEvent(result.body);
    return event === undefined ? { kind: "unavailable" } : { kind: "found", event };
  }
  switch (result.status) {
    case 404:
      return { kind: "ended" };
    case 400:
      return { kind: "missing" };
    case 429:
      return { kind: "throttled", wait: waitIn(result.body) };
    default:
      return { kind: "unavailable" };
  }
}

/** The plain join link of the event (`/{lang}/e/{code}`), which opens the app or the stores. */
export const joinPath = (language: string, joinCode: string): string =>
  `/${language}/e/${encodeURIComponent(joinCode)}`;

/** A name or venue in the page's language, else the other one, else empty (an event may be written in one language). */
export function textIn(
  text: Readonly<{ ar: string | null; en: string | null }>,
  language: Language,
): string {
  return (language === "ar" ? (text.ar ?? text.en) : (text.en ?? text.ar)) ?? "";
}
