import { VENUE_RADIUS, toWesternDigits, type MessageKey } from "@questify/shared";
import { isCoordinate, isRadius, pinTyped } from "#src/lib/coordinates.ts";
import { eventTimeLocks } from "#src/lib/event-time-locks.ts";
import { compared, draftOf, type EventDraft, type EventView } from "#src/lib/events.ts";
import { readMapPlace } from "#src/lib/map-place.ts";
import { between, movedEnd, timeProblems, type Times } from "#src/lib/wall-clock.ts";

/** What the Details form holds: the event as it is typed, for how long it runs, and what its pin was read from. */
export type Details = EventDraft &
  Times &
  Readonly<{
    /** A map link, or two numbers. Only the pin it holds is saved. */
    venueLink: string;
    /** The pin's numbers as they were before a link filled them, for when it is taken out again. */
    beforeLink: Pick<EventDraft, "venueLat" | "venueLng"> | null;
  }>;

export function detailsOf(event: EventView): Details {
  const draft = draftOf(event);
  const lengthMs = between(draft.startsAt, draft.endsAt);
  return { ...draft, lengthMs, venueLink: "", beforeLink: null };
}

/** The fields that say one thing together: my latitude over somebody else's longitude is no place at all. */
const ONE_PIN: readonly (keyof Details)[] = ["venueLink", "venueLat", "venueLng", "beforeLink"];

/**
 * The form over an event that has moved on meanwhile: what was typed here stays, and all the rest is as the event has it
 * now, so the next save does not put back what a colleague has changed.
 */
export function movedAlong(typed: Details, before: EventView, now: EventView): Details {
  const [was, is] = [detailsOf(before), detailsOf(now)];
  const own = (field: keyof Details) => compared(typed[field]) !== compared(was[field]);
  const kept = (Object.keys(is) as (keyof Details)[]).filter((field) =>
    ONE_PIN.includes(field) ? ONE_PIN.some((part) => own(part)) : own(field),
  );
  const details = { ...is, ...Object.fromEntries(kept.map((field) => [field, typed[field]])) };
  const { endsAt, beforeLink } = details;
  const { venueLat, venueLng } = is;
  return {
    ...details,
    ...movedEnd(details, endsAt),
    beforeLink: beforeLink === null ? null : { venueLat, venueLng },
  };
}

/** The fields that can be wrong. */
const FIELDS = [
  "name",
  "startsAt",
  "endsAt",
  "timezone",
  "venueLink",
  "venueLat",
  "venueLng",
  "venueRadius",
  "cityId",
  "interests",
  "joinMethods",
] as const;
export type DetailField = (typeof FIELDS)[number];
export type DetailProblems = Readonly<Partial<Record<DetailField, MessageKey>>>;

/** Every field, for when Save was pressed. */
export const EVERY_FIELD: ReadonlySet<DetailField> = new Set(FIELDS);

const PIN = ["venueLink", "venueLat", "venueLng", "venueRadius"] as const;
export type PinField = (typeof PIN)[number];

const PLACE = ["venueAr", "venueEn", ...PIN] as const;

/** What a map link was pasted for: the pin it holds. While it holds none, the pin is as it was before the link. */
export function pinnedBy(
  venueLink: string,
  { venueLat, venueLng, beforeLink }: Details,
): Partial<Details> {
  const before = beforeLink ?? { venueLat, venueLng };
  const place = readMapPlace(venueLink);
  return place === null
    ? { venueLink, ...before, beforeLink: null }
    : { venueLink, venueLat: place.lat, venueLng: place.lng, beforeLink: before };
}

/**
 * What was typed into a field of the pin, with the digits of either keyboard; a radius may be written "1,000". A number
 * that is put right by hand after a link is the person's own, and stays when the link goes.
 */
export function pinTypedAt(at: PinField, text: string, details: Details): Partial<Details> {
  if (at === "venueLink") {
    return pinnedBy(text, details);
  }
  const digits = toWesternDigits(text).replaceAll("٫", ".");
  return at === "venueRadius"
    ? { venueRadius: digits.replaceAll(/[,٬\s]/gu, "") }
    : { [at]: digits, beforeLink: null };
}

/** Whether the pin's fields have to be in sight: something in them is not saved, or has to be put right. */
export function pinInWork(details: Details, event: EventView, problems: DetailProblems): boolean {
  const saved = detailsOf(event);
  return PIN.some((at) => details[at] !== saved[at] || problems[at] !== undefined);
}

/**
 * Whether the form asks where the event is. An online one is nowhere, unless something was saved for it (the name of a
 * video room): that stays in sight, so nobody loses it unseen.
 */
export function asksPlace({ kind }: Pick<EventDraft, "kind">, event: EventView): boolean {
  const { venueAr, venueEn, venueLat, venueLng } = draftOf(event);
  return kind !== "virtual" || venueAr !== "" || venueEn !== "" || pinTyped(venueLat, venueLng);
}

/**
 * What a save may hold: what the event's state has fixed, and a place that is no longer asked for, are as they were
 * saved, whatever was typed before.
 */
export function openTo(details: Details, event: EventView): Details {
  const saved = detailsOf(event);
  const { zoneLocked, startsAtLocked, endsAtLocked } = eventTimeLocks(event.statusNow);
  const kept: readonly (keyof Details)[] = [
    ...(zoneLocked ? (["timezone", "dayStartHour", "cityId"] as const) : []),
    ...(startsAtLocked ? (["startsAt"] as const) : []),
    ...(endsAtLocked ? (["endsAt"] as const) : []),
    ...(asksPlace(details, event) ? [] : PLACE),
  ];
  return { ...details, ...Object.fromEntries(kept.map((field) => [field, saved[field]])) };
}

/**
 * What a save sends. Whoever takes the pin away empties its three fields; without a pin nobody asks how far around it is
 * the venue, so an empty radius stays as it was saved.
 */
export function sentOf(details: Details, event: EventView): Details {
  const { venueLat, venueLng, venueRadius } = details;
  return pinTyped(venueLat, venueLng) || radiusIsValid(venueRadius)
    ? details
    : { ...details, venueRadius: detailsOf(event).venueRadius };
}

const radiusIsValid = (radius: string): boolean =>
  isRadius(radius, VENUE_RADIUS.min, VENUE_RADIUS.max);

/** The venue's pin is two numbers and how far around it is still the venue, or none; and a link must hold one. */
const placeProblems = ({
  venueLink,
  venueLat,
  venueLng,
  venueRadius,
}: Details): DetailProblems => ({
  ...(venueLink.trim() === "" || readMapPlace(venueLink) !== null
    ? {}
    : { venueLink: "studio.details.noPlace" }),
  ...(pinTyped(venueLat, venueLng)
    ? {
        ...(isCoordinate(venueLat, 90) ? {} : { venueLat: "studio.details.lat" }),
        ...(isCoordinate(venueLng, 180) ? {} : { venueLng: "studio.details.lng" }),
        ...(radiusIsValid(venueRadius) ? {} : { venueRadius: "studio.details.radius" }),
      }
    : {}),
});

/** What has to be put right before the event can be saved, by field. */
export function problemsOf(details: Details, event: EventView): DetailProblems {
  const draft = openTo(details, event);
  const { nameAr, nameEn, endsAt, joinMethods } = draft;
  const earlier =
    event.statusNow === "live" && between(draftOf(event).endsAt, endsAt) < 0
      ? { endsAt: "events.liveHint" as const }
      : {};
  return {
    ...(nameAr.trim() === "" && nameEn.trim() === "" ? { name: "studio.pair.neither" } : {}),
    ...earlier,
    ...timeProblems(draft),
    ...placeProblems(draft),
    ...(joinMethods.length === 0 ? { joinMethods: "studio.details.oneWay" } : {}),
  };
}

/** A way to join, on or off. Only an event that everyone can find is in the public list. */
export const joinsWith = (
  methods: EventDraft["joinMethods"],
  method: EventDraft["joinMethods"][number],
  on: boolean,
): EventDraft["joinMethods"] =>
  on ? [...methods, method] : methods.filter((one) => one !== method);

/** Who can find the event. Leaving "Everyone" takes it off the public list with it. */
export const openedTo = (
  access: EventDraft["access"],
  joinMethods: EventDraft["joinMethods"],
): Pick<EventDraft, "access" | "joinMethods"> => ({
  access,
  joinMethods: access === "public" ? joinMethods : joinsWith(joinMethods, "public_list", false),
});
