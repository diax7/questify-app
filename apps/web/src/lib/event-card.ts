import {
  isNameAudience,
  readEventInvitation,
  type EventInvitation,
  type Language,
  type LocalizedText,
  type NameAudience,
} from "@questify/shared";

import { isRecord } from "#src/lib/is-record.ts";
import { translatorFor } from "#src/lib/language.ts";
import { askDoor, eventDoor, isEventCode, type EventRequest } from "#src/lib/public-door.ts";
import { waitOf } from "#src/lib/retry-after.ts";

type Text = Readonly<{ ar: string | null; en: string | null }>;

/** An event as its join card shows it (`GET /v1/public/events/{joinCode}`, T-111). */
export type CardEvent = Readonly<{
  id: string;
  joinCode: string;
  name: Text;
  venue: Text;
  kind: string;
  timezone: string;
  startsAt: string;
  endsAt: string;
  statusNow: "scheduled" | "live" | "ended";
  access: "public" | "unlisted" | "private";
  joinMethods?: readonly string[];
}>;

/** A public link follows the event's link permission. A QR-only event must still be joined by QR. */
export function browserJoinPath(
  event: CardEvent,
  language: Language,
  enabled: boolean,
): string | null {
  if (!enabled || event.statusNow === "ended" || !event.joinMethods?.includes("link")) {
    return null;
  }
  return `/play/join/${event.joinCode}?via=link&lang=${language}`;
}

/** What the organizer will see of a player, and for whom the full name is when the event shows it (ADR-400). */
export type JoinCard = Readonly<{
  title: LocalizedText;
  receives: readonly LocalizedText[];
  fullNameFor: NameAudience | null;
}>;

/** What the event offers, for its page (ADR-854). Nothing in it is ever missing: a part nobody filled in is empty. */
export type Invitation = EventInvitation & Readonly<{ welcomePoints: number | null }>;

type FoundCard = Readonly<{ event: CardEvent; card: JoinCard; invitation: Invitation }>;

export type CardResult =
  | (Readonly<{ kind: "found" }> & FoundCard)
  | Readonly<{ kind: "not_found" }>
  /** Too many wrong codes from this address; `wait` is the seconds until it may ask again, when the API named them. */
  | Readonly<{ kind: "throttled"; wait: number | null }>
  | Readonly<{ kind: "unavailable" }>;

const STATUSES = new Set(["scheduled", "live", "ended"]);
const ACCESS = new Set(["public", "unlisted", "private"]);

const isText = (value: unknown): value is Text =>
  isRecord(value) &&
  (value["ar"] === null || typeof value["ar"] === "string") &&
  (value["en"] === null || typeof value["en"] === "string");

const isLocalized = (value: unknown): value is LocalizedText =>
  isRecord(value) && typeof value["ar"] === "string" && typeof value["en"] === "string";

const EVENT_STRINGS = ["id", "joinCode", "kind", "timezone", "startsAt", "endsAt"] as const;

/** What the public list says about an event; its join card says more. */
export const isListEvent = (event: unknown): event is Omit<CardEvent, "access" | "joinMethods"> =>
  isRecord(event) &&
  EVENT_STRINGS.every((key) => typeof event[key] === "string") &&
  isText(event["name"]) &&
  isText(event["venue"]) &&
  STATUSES.has(String(event["statusNow"]));

const isEventShape = (event: Record<string, unknown>): boolean =>
  (event["joinMethods"] === undefined || Array.isArray(event["joinMethods"])) &&
  ACCESS.has(String(event["access"])) &&
  isListEvent(event);

const isCardShape = (
  card: Record<string, unknown>,
): card is Record<string, unknown> & Omit<JoinCard, "fullNameFor"> =>
  isLocalized(card["title"]) &&
  Array.isArray(card["receives"]) &&
  card["receives"].every(isLocalized);

/** Who will see a player's full name; null for an event that shows usernames only. */
function fullNameFor(card: Readonly<Record<string, unknown>>): NameAudience | null {
  const notice = card["nameNotice"];
  const audience = isRecord(notice) ? notice["audience"] : null;
  return isNameAudience(audience) ? audience : null;
}

const FULL_NAME = {
  staff: "arrival.fullNameStaff",
  everyone: "arrival.fullNameEveryone",
} as const satisfies Record<NameAudience, string>;

/**
 * What the organizer will see, line by line and in the app's order: the full name first (ADR-894). What the event asks is
 * answered on the app's card, so a page without fields names the answers and points at none.
 */
export function seenByOrganizer(card: JoinCard, language: Language): readonly string[] {
  const t = translatorFor(language);
  const lines = card.receives.map((item) =>
    item[language] === t("joinCard.answers") ? t("visit.answers") : item[language],
  );
  return card.fullNameFor === null ? lines : [t(FULL_NAME[card.fullNameFor]), ...lines];
}

/** The points a player gets for joining; null for none. */
function welcomePointsOf(event: Record<string, unknown>): number | null {
  const join = event["join"];
  const points = isRecord(join) ? join["welcomePoints"] : null;
  return typeof points === "number" && points > 0 ? points : null;
}

/**
 * Checks the answer's shape, so a changed API shows the "couldn't load" state instead of a broken page. What the event
 * offers is read part by part: one that is missing is left out of the page.
 */
export function readCard(body: unknown): FoundCard | undefined {
  if (!isRecord(body) || !isRecord(body["event"]) || !isRecord(body["card"])) {
    return undefined;
  }
  const event = body["event"];
  const card = body["card"];
  if (!isEventShape(event) || !isCardShape(card)) {
    return undefined;
  }
  return {
    event: event as unknown as CardEvent,
    card: { title: card.title, receives: card.receives, fullNameFor: fullNameFor(card) },
    invitation: { ...readEventInvitation(event), welcomePoints: welcomePointsOf(event) },
  };
}

/** Reads one event's join card by its code. */
export async function fetchCard(request: EventRequest): Promise<CardResult> {
  if (!isEventCode(request.code)) {
    return { kind: "not_found" };
  }
  try {
    return await cardResultOf(await askDoor(request, eventDoor(request.code)));
  } catch {
    return { kind: "unavailable" };
  }
}

/** What the API's answer means: not found, throttled, the card, or unavailable for anything else. */
async function cardResultOf(response: Response): Promise<CardResult> {
  if (response.status === 404) {
    return { kind: "not_found" };
  }
  if (response.status === 429) {
    return { kind: "throttled", wait: await waitOf(response) };
  }
  const read = response.ok ? readCard(await response.json().catch(() => undefined)) : undefined;
  return read === undefined ? { kind: "unavailable" } : { kind: "found", ...read };
}

/** The Play link with the install referrer that opens this event's card after install (FR-113). */
export function playStoreLink(playStoreUrl: string, code: string): string {
  const url = new URL(playStoreUrl);
  url.searchParams.set("referrer", `join=${code.toUpperCase()}`);
  return url.toString();
}
