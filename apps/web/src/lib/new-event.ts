import { toLocalInput, type Language, type MessageKey } from "@questify/shared";
import { BLANK_DRAFT, createBodyOf, type EventDraft, type EventView } from "#src/lib/events.ts";
import { translatorFor } from "#src/lib/language.ts";
import type { WebArtName } from "#src/lib/art-names.ts";
import { between, later, timeProblems, type Times } from "#src/lib/wall-clock.ts";

/**
 * A new event is one press and five fields (OD-22): where it starts from, then its name, its times, its kind and its
 * place. Everything else has a value that works and is changed later, on the event's Details page.
 */

export const STEPS = ["start", "basics", "look"] as const;
export type NewStep = (typeof STEPS)[number];

/** What a new event starts from. */
export type Source =
  | Readonly<{ kind: "blank" }>
  | Readonly<{ kind: "template"; key: string }>
  | Readonly<{ kind: "copy"; event: EventView }>;

/** The cover of each template, so the choice is made by looking. A template this version does not know gets the mountain. */
const COVERS: Readonly<Record<string, WebArtName>> = {
  conference: "cover-expo",
  festival: "cover-festival",
  campus: "cover-campus",
  corporate: "cover-garden",
};
export const coverOf = (template: string): WebArtName => COVERS[template] ?? "cover-mountain";

/** The five fields. */
export type Basics = Times &
  Pick<EventDraft, "nameAr" | "nameEn" | "kind" | "venueAr" | "venueEn" | "timezone">;

const DAY_MS = 24 * 3_600_000;
/** A new event runs from 16:00 to 22:00 tomorrow, by the clock of its own zone. */
const USUAL = { clock: "16:00", lengthMs: 6 * 3_600_000 } as const;

function tomorrow(now: number, timezone: string, clock: string, lengthMs: number) {
  const today = toLocalInput(new Date(now), timezone).slice(0, 10);
  const startsAt = later(`${today}T${clock}`, DAY_MS);
  return { startsAt, endsAt: later(startsAt, lengthMs), lengthMs };
}

/** The name of a copy, marked as one in its own language; a language the source has no name in stays empty. */
const marked = (name: string | null, language: Language): string =>
  name === null ? "" : translatorFor(language)("events.copyOf", { name });

/** One name for each start, for what was typed after choosing it. */
export const startName = (source: Source): string =>
  JSON.stringify(source.kind === "copy" ? [source.kind, source.event.id] : source);

/** What the form holds when it opens. */
export function freshBasics(source: Source, now: number): Basics {
  if (source.kind !== "copy") {
    const { nameAr, nameEn, kind, venueAr, venueEn, timezone } = BLANK_DRAFT;
    const times = tomorrow(now, timezone, USUAL.clock, USUAL.lengthMs);
    return { nameAr, nameEn, kind, venueAr, venueEn, timezone, ...times };
  }
  const { name, venue, kind, timezone, startsAt, endsAt } = source.event;
  const from = toLocalInput(new Date(startsAt), timezone);
  const length = between(from, toLocalInput(new Date(endsAt), timezone));
  return {
    nameAr: marked(name.ar, "ar"),
    nameEn: marked(name.en, "en"),
    kind,
    venueAr: venue.ar ?? "",
    venueEn: venue.en ?? "",
    timezone,
    // The same hours as the event it copies, for as long, tomorrow.
    ...tomorrow(now, timezone, from.slice(11), length),
  };
}

/** Whether the form holds something it did not open with. */
export const isTyped = (basics: Basics, first: Basics): boolean =>
  (Object.keys(first) as (keyof Basics)[]).some((field) => basics[field] !== first[field]);

const NAMES = { ar: "nameAr", en: "nameEn" } as const;
const VENUES = { ar: "venueAr", en: "venueEn" } as const;

/** Whether one of the fields on the form has something in this language. A copy keeps its place and does not ask for it. */
export const writtenIn = (basics: Basics, language: Language, { kind }: Source): boolean =>
  basics[NAMES[language]] !== "" || (kind !== "copy" && basics[VENUES[language]] !== "");

/** The fields that can be wrong, in the order they stand on the page: the first bad one gets the focus. */
export const CHECKED = ["name", "startsAt", "endsAt"] as const;
export type Checked = (typeof CHECKED)[number];
export type Problems = Readonly<Partial<Record<Checked, MessageKey>>>;

/** What has to be put right before the event can be created, by field. */
export const problemsOf = (basics: Basics): Problems => ({
  ...(basics.nameAr.trim() === "" && basics.nameEn.trim() === ""
    ? { name: "studio.new.nameNeeded" }
    : {}),
  ...timeProblems(basics),
});

export type CreateCall = Readonly<{ path: string; body: Record<string, unknown> }>;

/** The call that makes the event: a new one, with or without a template, or a copy (FR-1001, FR-1015, FR-1016). */
export function createCallOf(events: string, source: Source, basics: Basics): CreateCall {
  if (source.kind === "copy") {
    const { nameAr, nameEn, startsAt, endsAt } = basics;
    return {
      path: `${events}/${source.event.id}/duplicate`,
      body: { name: { ar: nameAr, en: nameEn }, startsAt, endsAt },
    };
  }
  // An online event has no place, even when one was typed before the kind changed.
  const place = basics.kind === "virtual" ? { venueAr: "", venueEn: "" } : {};
  const draft: EventDraft = { ...BLANK_DRAFT, ...basics, ...place };
  return {
    path: events,
    body: createBodyOf(draft, source.kind === "template" ? source.key : undefined),
  };
}

/** What step 2 starts from when nothing is copied: the template its address names, or nothing. */
export const startOf = (template: string | null): Source =>
  template === null ? { kind: "blank" } : { kind: "template", key: template };

/** The event an address says to copy; undefined when it is not among this organizer's: then the person chooses one. */
export function copyOf(id: string | null, events: readonly EventView[]): Source | undefined {
  const event = events.find((one) => one.id === id);
  return event === undefined ? undefined : { kind: "copy", event };
}
