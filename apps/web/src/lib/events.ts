import {
  VENUE_RADIUS,
  toLocalInput,
  type AccentKey,
  type Language,
  type MessageKey,
} from "@questify/shared";
import { pinTyped } from "#src/lib/coordinates.ts";
import { isRecord } from "#src/lib/is-record.ts";
import type { Suspension } from "#src/lib/staff-api.ts";

export const KINDS = ["physical", "virtual", "workplace"] as const;
export const ACCESS = ["public", "unlisted", "private"] as const;
export const JOIN_METHODS = ["code", "qr", "link", "public_list"] as const;
export type EventStatus = "draft" | "scheduled" | "live" | "ended" | "archived";

/** How an event's status badge is coloured: live stands out, scheduled is news, the rest are plain. */
export const STATUS_TONE = {
  draft: "neutral",
  scheduled: "info",
  live: "success",
  ended: "neutral",
  archived: "neutral",
} as const satisfies Record<EventStatus, "neutral" | "info" | "success">;

/** An event as the API answers it (apps/api/src/events/routes.ts). */
export type EventView = Readonly<{
  id: string;
  joinCode: string;
  name: Readonly<{ ar: string | null; en: string | null }>;
  kind: (typeof KINDS)[number];
  venue: Readonly<{ ar: string | null; en: string | null }>;
  /** The venue's pin and radius, for the far-from-venue flag (T-303b); no pin means no such flag. */
  venuePin: Readonly<{ lat: number; lng: number }> | null;
  venueRadiusM: number;
  /** The event's city from `GET /v1/cities` (T-403); none for an online event; fixed once the event is live. */
  cityId: string | null;
  /** The event's interests from `GET /v1/interests` (T-407), at most 3; absent from an older API. */
  interests?: readonly string[];
  access: (typeof ACCESS)[number];
  joinMethods: readonly (typeof JOIN_METHODS)[number][];
  timezone: string;
  dayStartHour: number;
  startsAt: string;
  endsAt: string;
  status: EventStatus;
  statusNow: EventStatus;
  /** Questify's suspension of it (T-701), on the list and on the single read; absent from an older API. */
  suspension?: Suspension | null;
  /** The event's own ranking switch (FR-607). */
  ranking: boolean;
  /** Today's ranking switch for a multi-day event (FR-608). */
  rankingToday: boolean;
  /** The event's share quests switch (FR-219). */
  shareQuests: boolean;
  /** The event's meet-someone switch (FR-1009). */
  meetSomeone: boolean;
  /** The event's mini-games switch (FR-1009, ADR-213). */
  miniGames: boolean;
  /** The event's community quests switch (T-306b, ADR-226). */
  community: boolean;
  /** The event's flash quests and double points switches (T-307); absent from an older API, read as on. */
  flashQuests?: boolean;
  boosts?: boolean;
  /** The event's help desk switch (T-310); absent from an older API, read as on. */
  helpDesk?: boolean;
  /** The event's quest ratings switch (T-508, FR-1623); off unless the API says so. */
  questRatings?: boolean;
  /** The event's shop, live polls, maps and agenda switches (T-602, FR-1009); absent from an older API, read as on. */
  shop?: boolean;
  polls?: boolean;
  maps?: boolean;
  agenda?: boolean;
  /** The event's look (T-602, FR-1023): its accent colour from the curated list, or none. */
  branding?: Readonly<{ accent: AccentKey | null; logo?: string; banner?: string }>;
  /** The event's bar and Home layout (T-606, FR-1749); read it with `readEventLayout`, as an older API sends none. */
  layout?: unknown;
  /** The event's words (FR-404, FR-940); on the single read only, so read it with `readEventTerms`. */
  terms?: unknown;
  /** The labels the event renamed (FR-1843, T-614); on the single read only, so read it with `readEventTexts`. */
  texts?: unknown;
}>;

/** The organizer's events as `GET …/events` answers them, the newest first; undefined for anything else. */
export function readEvents(body: unknown): readonly EventView[] | undefined {
  const events = isRecord(body) ? body["events"] : undefined;
  return Array.isArray(events) ? (events as readonly EventView[]) : undefined;
}

/** One event as `GET …/events/{id}` answers it; undefined for anything else. */
export function readEvent(body: unknown): EventView | undefined {
  const event = isRecord(body) ? body["event"] : undefined;
  return isRecord(event) && typeof event["id"] === "string"
    ? (event as unknown as EventView)
    : undefined;
}

/** The name in the page's language, else the other one (an event needs only one). */
export function nameFor(event: Pick<EventView, "name">, language: Language): string {
  const other = language === "ar" ? event.name.en : event.name.ar;
  return event.name[language] ?? other ?? "";
}

/** Questify has suspended it (ADR-406): its team can only look, and for its players it is not there. */
export const isSuspended = ({ suspension = null }: Pick<EventView, "suspension">): boolean =>
  suspension !== null;

/** An organizer's events as they stand: when Questify has suspended the organizer, each of them is suspended with it. */
export const standingUnder = (
  organizer: Suspension | null,
  events: readonly EventView[],
): readonly EventView[] =>
  organizer === null ? events : events.map((event) => ({ ...event, suspension: organizer }));

/** What an event's state chip says, and its colour: that it is suspended goes before everything its dates say. */
export const chipOf = (
  event: Pick<EventView, "statusNow" | "suspension">,
): Readonly<{ says: MessageKey; tone: "neutral" | "info" | "success" | "warning" }> =>
  isSuspended(event)
    ? { says: "studio.state.suspended", tone: "warning" }
    : { says: `events.status.${event.statusNow}`, tone: STATUS_TONE[event.statusNow] };

/** Zones organizers in the region use most, shown first; every zone the browser knows follows. */
export const COMMON_ZONES = [
  "Asia/Riyadh",
  "Asia/Dubai",
  "Asia/Kuwait",
  "Asia/Qatar",
  "Asia/Bahrain",
  "Asia/Muscat",
  "Africa/Cairo",
  "Asia/Amman",
  "UTC",
] as const;

/** What the form holds: times as the wall clock in the chosen zone, the way date-time fields show them. */
export type EventDraft = Readonly<{
  nameAr: string;
  nameEn: string;
  kind: EventView["kind"];
  venueAr: string;
  venueEn: string;
  /** The venue pin and its radius as typed; both pin numbers empty means no pin. */
  venueLat: string;
  venueLng: string;
  venueRadius: string;
  /** A city id from the seeded list, or null for none (`kind` online always sends none). */
  cityId: string | null;
  /** Interest ids from the catalog, at most 3 (T-407). */
  interests: readonly string[];
  timezone: string;
  startsAt: string;
  endsAt: string;
  dayStartHour: number;
  access: EventView["access"];
  joinMethods: readonly EventView["joinMethods"][number][];
}>;

/** A new event's starting values: in Riyadh time, every way to join but the public list. */
export const BLANK_DRAFT: EventDraft = {
  nameAr: "",
  nameEn: "",
  kind: "physical",
  venueAr: "",
  venueEn: "",
  venueLat: "",
  venueLng: "",
  venueRadius: String(VENUE_RADIUS.default),
  cityId: null,
  interests: [],
  timezone: "Asia/Riyadh",
  startsAt: "",
  endsAt: "",
  dayStartHour: 4,
  access: "public",
  joinMethods: ["code", "qr", "link"],
};

export function draftOf(event: EventView): EventDraft {
  return {
    nameAr: event.name.ar ?? "",
    nameEn: event.name.en ?? "",
    kind: event.kind,
    venueAr: event.venue.ar ?? "",
    venueEn: event.venue.en ?? "",
    venueLat: event.venuePin === null ? "" : String(event.venuePin.lat),
    venueLng: event.venuePin === null ? "" : String(event.venuePin.lng),
    venueRadius: String(event.venueRadiusM),
    cityId: event.cityId,
    interests: event.interests ?? [],
    timezone: event.timezone,
    startsAt: toLocalInput(new Date(event.startsAt), event.timezone),
    endsAt: toLocalInput(new Date(event.endsAt), event.timezone),
    dayStartHour: event.dayStartHour,
    access: event.access,
    joinMethods: event.joinMethods,
  };
}

const fieldsOf = (draft: EventDraft): Record<string, unknown> => ({
  name: { ar: draft.nameAr, en: draft.nameEn },
  kind: draft.kind,
  venue: { ar: draft.venueAr, en: draft.venueEn },
  venuePin: pinTyped(draft.venueLat, draft.venueLng)
    ? { lat: Number(draft.venueLat), lng: Number(draft.venueLng) }
    : null,
  venueRadiusM: Number(draft.venueRadius),
  // An online event has no city, even when one was picked before the kind changed.
  cityId: draft.kind === "virtual" ? null : draft.cityId,
  interests: draft.interests,
  access: draft.access,
  joinMethods: draft.joinMethods,
  dayStartHour: draft.dayStartHour,
});

/** The body to create an event: everything, times read in the chosen zone, and the template it starts from (FR-1015). */
export function createBodyOf(draft: EventDraft, template?: string): Record<string, unknown> {
  return {
    ...fieldsOf(draft),
    timezone: draft.timezone,
    startsAt: draft.startsAt,
    endsAt: draft.endsAt,
    ...(template === undefined ? {} : { template }),
  };
}

/** Whether the draft moves the times or the zone of an event players may already see (anything but a draft). */
export function timesChanged(draft: EventDraft, event: EventView): boolean {
  if (event.statusNow === "draft") {
    return false;
  }
  const before = draftOf(event);
  return (
    draft.timezone !== before.timezone ||
    draft.startsAt !== before.startsAt ||
    draft.endsAt !== before.endsAt
  );
}

/** What an edit is told by. A choice of several is the same in any order: one taken off and put back is no edit. */
export const compared = (value: unknown): string =>
  JSON.stringify(Array.isArray(value) ? value.toSorted() : value);

/**
 * The body to edit an event: only what changed. A new zone or start sends the zone and both times, since the form
 * shows wall-clock times and the API reads them in the zone sent; a new end alone sends only the end. An unchanged
 * start never reaches a live event's lock.
 */
export function editBodyOf(draft: EventDraft, before: EventDraft): Record<string, unknown> {
  const now = fieldsOf(draft);
  const then = fieldsOf(before);
  const body: Record<string, unknown> = Object.fromEntries(
    Object.entries(now).filter(([key, value]) => compared(value) !== compared(then[key])),
  );
  if (draft.timezone !== before.timezone || draft.startsAt !== before.startsAt) {
    return { ...body, timezone: draft.timezone, startsAt: draft.startsAt, endsAt: draft.endsAt };
  }
  return draft.endsAt === before.endsAt ? body : { ...body, endsAt: draft.endsAt };
}

/** Whether the form holds edits the saved event does not have: what saving it would send is not empty. */
export const hasUnsavedEdits = (draft: EventDraft, event: EventView): boolean =>
  Object.keys(editBodyOf(draft, draftOf(event))).length > 0;
