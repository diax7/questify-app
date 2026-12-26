import { inboxSchema, readinessSchema } from "@questify/shared";
import { standingUnder, type EventStatus, type EventView } from "#src/lib/events.ts";
import {
  CONTROL,
  FACE,
  REPORT,
  checklistOf,
  closingStep,
  inboxCount,
  launchStep,
  type Checklist,
  type Face,
  type Step,
} from "#src/lib/overview.ts";
import { resultsOf, type Place, type ResultsState } from "#src/lib/prizes.ts";
import { isReadOnly } from "#src/lib/read-only.ts";
import type { Membership } from "#src/lib/staff-api.ts";

/** An event with the organizer it belongs to: a person can work for several. */
export type OwnedEvent = Readonly<{
  event: Pick<
    EventView,
    "id" | "name" | "statusNow" | "suspension" | "startsAt" | "endsAt" | "timezone" | "branding"
  >;
  organizerId: string;
  organizerName: string;
  owner: boolean;
  /** This person can change nothing in it now, so no button of its card leads to a change. */
  readOnly: boolean;
}>;

/** One organizer's events as Home shows them to this member. */
export const ownedBy = (
  membership: Membership,
  events: readonly EventView[],
): readonly OwnedEvent[] =>
  standingUnder(membership.suspension, events).map((event) => ({
    event,
    organizerId: membership.organizerId,
    organizerName: membership.organizerName,
    owner: membership.role === "owner",
    readOnly: isReadOnly(membership, { id: event.id, suspension: event.suspension ?? null }),
  }));

export type HomeCard = Readonly<{ when: "now" | "next" | "last"; of: OwnedEvent }>;

/** Several events can run at once; more than these are one press away, on the Events page. */
export const NOW_MOST = 3;

const at = (iso: string): number => Date.parse(iso);

/**
 * What Home shows (OD-19), the first one large: the events that run now, the one that ends first in front; the next to
 * come; and the last that ended, because its results may still wait. A draft whose dates have passed is shown only when
 * no other event is to come: it needs new dates before anything else.
 */
export function homeCards(events: readonly OwnedEvent[], now: number): readonly HomeCard[] {
  const having = (face: Face) => events.filter(({ event }) => FACE[event.statusNow] === face);
  const starts = (one: OwnedEvent, other: OwnedEvent) =>
    at(one.event.startsAt) - at(other.event.startsAt);
  const ends = (one: OwnedEvent, other: OwnedEvent) =>
    at(one.event.endsAt) - at(other.event.endsAt);
  const coming = having("before").toSorted(starts);
  const next = coming.find(({ event }) => at(event.endsAt) > now) ?? coming.at(-1);
  const last = having("after").toSorted(ends).at(-1);
  return [
    ...having("live")
      .toSorted(ends)
      .slice(0, NOW_MOST)
      .map((of) => ({ when: "now", of }) as const),
    ...(next === undefined ? [] : [{ when: "next", of: next } as const]),
    ...(last === undefined ? [] : [{ when: "last", of: last } as const]),
  ];
}

/** The one read behind a card, under its event's address: what is happening there, and what to do next. */
export const CARD_READS: Readonly<Record<HomeCard["when"], string>> = {
  now: "/inbox",
  next: "/readiness",
  last: "/results",
};

export type CardNews = Readonly<{
  /** How far the checklist is, before the launch. */
  ready: Checklist | null;
  /** The Inbox's own number, while the event runs. */
  waiting: number | null;
  /** The first three, after the end; none when nobody scored. */
  winners: readonly Place[];
  /** The main button: what the event's own page asks for next, and the control room of one that runs. */
  step: Step;
}>;

const NO_NEWS = { ready: null, waiting: null, winners: [] } as const;

/** What a card's button does when nothing better is known. */
export const OPEN_EVENT: Step = { says: "studio.new.open", path: "" };

/**
 * What a card's button does without its read. A live event always has the same one; for the others the place of the
 * button is kept empty (null) while the answer is on its way, so its words never change under a finger.
 */
export const stepWithout = (when: HomeCard["when"], read: "loading" | "failed"): Step | null => {
  if (when === "now") {
    return CONTROL;
  }
  return read === "failed" ? OPEN_EVENT : null;
};

type Looks = Readonly<{ statusNow: EventStatus; owner: boolean; readOnly: boolean }>;

/** The checklist's next line. Where nothing can be changed, the event's own page, which says why. */
const nextStep = (checklist: Checklist, { statusNow, readOnly }: Looks): Step =>
  (readOnly ? null : launchStep(checklist, statusNow)) ?? OPEN_EVENT;

/** The next thing to close, or the report, as on the event's own page. */
const lastStep = (results: ResultsState | null, looks: Looks): Step =>
  looks.readOnly ? REPORT : closingStep(results, looks);

/** What the read behind a card says; undefined for an answer of another shape. */
export function newsOf(when: HomeCard["when"], looks: Looks, body: unknown): CardNews | undefined {
  if (when === "now") {
    const { data: inbox } = inboxSchema.safeParse(body);
    return inbox === undefined
      ? undefined
      : { ...NO_NEWS, waiting: inboxCount(inbox), step: CONTROL };
  }
  if (when === "next") {
    const { data: readiness } = readinessSchema.safeParse(body);
    if (readiness === undefined) {
      return undefined;
    }
    const checklist = checklistOf(readiness, looks.owner);
    return { ...NO_NEWS, ready: checklist, step: nextStep(checklist, looks) };
  }
  const results = resultsOf(body);
  return results === undefined
    ? undefined
    : {
        ...NO_NEWS,
        winners: results.places.slice(0, 3),
        step: lastStep(results.state, looks),
      };
}
