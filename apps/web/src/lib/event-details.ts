import { VENUE_RADIUS, toWesternDigits, type MessageKey } from "@questify/shared";
import { isCoordinate, isRadius, pinTyped } from "#src/lib/coordinates.ts";
import { eventTimeLocks } from "#src/lib/event-time-locks.ts";
import { draftOf, type EventDraft, type EventView } from "#src/lib/events.ts";
import { readMapPlace } from "#src/lib/map-place.ts";
import { between, timeProblems, type Times } from "#src/lib/wall-clock.ts";

/** What the Details form holds: the event as it is typed, for how long it runs, and what its pin was read from. */
export type Details = EventDraft &
  Times &
  Readonly<{
    /** A map link, or two numbers. Only the pin it holds is saved. */
    venueLink: string;
  }>;

export function detailsOf(event: EventView): Details {
  const draft = draftOf(event);
  return { ...draft, lengthMs: between(draft.startsAt, draft.endsAt), venueLink: "" };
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

/** What a map link was pasted for: the pin it holds, when it holds one. */
export function pinnedBy(venueLink: string): Partial<Details> {
  const place = readMapPlace(venueLink);
  return place === null ? { venueLink } : { venueLink, venueLat: place.lat, venueLng: place.lng };
}

/** What was typed into a field of the pin, with the digits of either keyboard; a radius may be written "1,000". */
export function pinTypedAt(at: PinField, text: string): Partial<Details> {
  if (at === "venueLink") {
    return pinnedBy(text);
  }
  const digits = toWesternDigits(text).replaceAll("٫", ".");
  return { [at]: at === "venueRadius" ? digits.replaceAll(/[,٬\s]/gu, "") : digits };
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

/** The venue's pin is two numbers or none, and a link must hold one; its radius is always a number. */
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
      }
    : {}),
  ...(isRadius(venueRadius, VENUE_RADIUS.min, VENUE_RADIUS.max)
    ? {}
    : { venueRadius: "studio.details.radius" }),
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
    ...(nameAr.trim() === "" && nameEn.trim() === "" ? { name: "studio.new.nameNeeded" } : {}),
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
