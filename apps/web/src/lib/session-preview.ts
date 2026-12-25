import type { PreviewTeam, SessionKind, TeamSession } from "@questify/shared";
import { dayOf, type EventClock } from "#src/lib/agenda-day.ts";
import { namesIn, type SessionTyped } from "#src/lib/session-form.ts";
import { typedText, typedTime } from "#src/lib/typed-preview.ts";

/**
 * The session somebody writes, as the live phone beside its form shows it: the agenda is open, whatever hides it in the
 * event, and holds this session among its neighbours of that day, because that is what is looked at (R29).
 */

/** What each kind is called while a session has no title. */
export type KindNames = Readonly<Record<SessionKind, Readonly<{ ar: string; en: string }>>>;

/** Where the draft lies: the agenda as it is now, the event's clock, and the id the phone knows the session by. */
export type Around = Readonly<{
  sessions: readonly TeamSession[];
  clock: EventClock;
  id: string;
  kinds: KindNames;
}>;

const HOUR_MS = 3_600_000;

const count = (value: number): number | null =>
  Number.isInteger(value) && value > 0 ? value : null;

/** The texts as they are read: the kind's own name while nothing is written. */
function wordsOf(typed: SessionTyped, kinds: KindNames) {
  const { kind, titleAr, titleEn, descriptionAr, descriptionEn, placeAr, placeEn } = typed;
  const title = typedText(titleAr, titleEn);
  const description = typedText(descriptionAr, descriptionEn);
  const place = typedText(placeAr, placeEn);
  const named = title.ar !== null || title.en !== null;
  return {
    kind,
    titleAr: named ? title.ar : kinds[kind].ar,
    titleEn: named ? title.en : kinds[kind].en,
    descriptionAr: description.ar,
    descriptionEn: description.en,
    placeAr: place.ar,
    placeEn: place.en,
    speakers: namesIn(typed.speakers),
  };
}

/** When it runs: from the event's start while no start is typed, and for an hour while no end is. */
function timesOf({ startsAt, endsAt }: SessionTyped, { zone, startsAt: opens }: EventClock) {
  const starts = typedTime(startsAt, zone) ?? opens;
  const ends = typedTime(endsAt, zone);
  return {
    startsAt: starts,
    endsAt:
      ends !== null && ends > starts ? ends : new Date(Date.parse(starts) + HOUR_MS).toISOString(),
  };
}

/** The numbers the server keeps of a session; a new one has none yet. */
const fresh = {
  registrationOpen: true,
  registered: 0,
  attended: 0,
  walkInCount: 0,
  noShows: 0,
} as const;

function written(typed: SessionTyped, { sessions, clock, id, kinds }: Around): TeamSession {
  const saved = sessions.find((session) => session.id === id);
  const { access, walkIns, questId, closesAt } = typed;
  const door =
    access === "open"
      ? { seats: null, closesAt: null }
      : { seats: count(typed.seats), closesAt: typedTime(closesAt, clock.zone) };
  return {
    ...fresh,
    ...saved,
    id,
    ...wordsOf(typed, kinds),
    ...timesOf(typed, clock),
    access,
    ...door,
    walkIns,
    reminderMinutes: count(typed.reminderMinutes) ?? 0,
    questId: questId === "" ? null : questId,
    points: count(typed.points) ?? 0,
  };
}

const starts = ({ startsAt }: TeamSession): number => Date.parse(startsAt);

/**
 * The other sessions of its day, from the last one before it on: so it is in sight on the phone, between its neighbours,
 * however long the evening is.
 */
function neighbours(own: TeamSession, { sessions, clock }: Around): readonly TeamSession[] {
  const day = dayOf(own.startsAt, clock);
  const others = sessions
    .filter((other) => other.id !== own.id && dayOf(other.startsAt, clock) === day)
    .toSorted((one, other) => starts(one) - starts(other));
  const next = others.findIndex((other) => starts(other) >= starts(own));
  return others.slice(Math.max(0, (next < 0 ? others.length : next) - 1));
}

/** The event with this one session as it is typed, among its neighbours. */
export function withSession(team: PreviewTeam, typed: SessionTyped, place: Around): PreviewTeam {
  const own = written(typed, place);
  return {
    ...team,
    features: team.features.map((feature) =>
      feature.key === "agenda" ? { ...feature, state: "on" } : feature,
    ),
    sessions: [own, ...neighbours(own, place)],
  };
}
