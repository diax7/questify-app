import {
  SESSION_LIMITS,
  toInstant,
  toLocalInput,
  type MessageKey,
  type SessionAccess,
  type SessionBody,
  type SessionKind,
  type TeamSession,
} from "@questify/shared";
import type { EventClock } from "#src/lib/agenda-day.ts";
import type { PlaceNames } from "#src/lib/agenda-lanes.ts";
import {
  NONE,
  firstOfEach,
  range,
  type Found,
  type Limits,
  type Problems,
} from "#src/lib/form-problems.ts";
import { isRecord } from "#src/lib/is-record.ts";
import { sessionIssueKey } from "#src/lib/sessions.ts";
import { errorCodeOf } from "#src/lib/sign-in-errors.ts";
import { between, isTime, later } from "#src/lib/wall-clock.ts";

/** A session as it is typed: its times on the event's own clock, and its numbers as numbers (`NaN` is none). */
export type SessionTyped = Readonly<{
  kind: SessionKind;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  placeAr: string;
  placeEn: string;
  /** A name a line. */
  speakers: string;
  startsAt: string;
  endsAt: string;
  /** How long it lasts: the end moves along when the start is moved. */
  lengthMs: number;
  access: SessionAccess;
  seats: number;
  closesAt: string;
  walkIns: boolean;
  reminderMinutes: number;
  /** `""` is none. */
  questId: string;
  points: number;
}>;

const HOUR_MS = 3_600_000;

const localOf = (instant: string | null, zone: string): string =>
  instant === null ? "" : toLocalInput(new Date(instant), zone);

/** A new session of an hour, or of what is left until the event ends. */
export function newSession(
  startsAt: string,
  clock: EventClock,
  place: PlaceNames | undefined,
): SessionTyped {
  const left = between(startsAt, localOf(clock.endsAt, clock.zone));
  const lengthMs = left > 0 ? Math.min(HOUR_MS, left) : HOUR_MS;
  return {
    kind: "talk",
    titleAr: "",
    titleEn: "",
    descriptionAr: "",
    descriptionEn: "",
    placeAr: place?.ar ?? "",
    placeEn: place?.en ?? "",
    speakers: "",
    startsAt,
    endsAt: isTime(startsAt) ? later(startsAt, lengthMs) : "",
    lengthMs,
    access: "open",
    seats: Number.NaN,
    closesAt: "",
    walkIns: false,
    reminderMinutes: SESSION_LIMITS.reminderMinutes.default,
    questId: "",
    points: Number.NaN,
  };
}

const orEmpty = (text: string | null): string => text ?? "";

/** A saved session as its form shows it. */
export function sessionTyped(session: TeamSession, zone: string): SessionTyped {
  const startsAt = localOf(session.startsAt, zone);
  const endsAt = localOf(session.endsAt, zone);
  return {
    kind: session.kind,
    titleAr: orEmpty(session.titleAr),
    titleEn: orEmpty(session.titleEn),
    descriptionAr: orEmpty(session.descriptionAr),
    descriptionEn: orEmpty(session.descriptionEn),
    placeAr: orEmpty(session.placeAr),
    placeEn: orEmpty(session.placeEn),
    speakers: session.speakers.join("\n"),
    startsAt,
    endsAt,
    lengthMs: between(startsAt, endsAt),
    access: session.access,
    seats: session.seats ?? Number.NaN,
    closesAt: localOf(session.closesAt, zone),
    walkIns: session.walkIns,
    reminderMinutes: session.reminderMinutes,
    questId: orEmpty(session.questId),
    points: session.points === 0 ? Number.NaN : session.points,
  };
}

/** The same session once more, right after the first one while the event still runs then. */
export function sessionAgain(session: TeamSession, clock: EventClock): SessionTyped {
  const typed = sessionTyped(session, clock.zone);
  const { startsAt, endsAt, closesAt, lengthMs } = typed;
  const moved = later(endsAt, lengthMs);
  return moved > localOf(clock.endsAt, clock.zone)
    ? typed
    : {
        ...typed,
        startsAt: endsAt,
        endsAt: moved,
        closesAt: closesAt === "" ? "" : later(closesAt, between(startsAt, endsAt)),
      };
}

const textOrNull = (text: string): string | null => (text.trim() === "" ? null : text.trim());

/** The names somebody wrote, a name a line. */
export const namesIn = (speakers: string): string[] =>
  speakers
    .split("\n")
    .map((name) => name.trim())
    .filter((name) => name !== "");

const instantOf = (local: string, zone: string): string => toInstant(local, zone).toISOString();
const orNone = <None>(value: number, none: None): number | None =>
  Number.isNaN(value) ? none : value;

/** What is asked of whoever comes to the door. */
function doorOf(typed: SessionTyped, zone: string) {
  const { access, seats, closesAt, walkIns } = typed;
  return access === "open"
    ? ({ access, seats: null, closesAt: null, walkIns: false } as const)
    : ({
        access,
        seats: orNone(seats, null),
        closesAt: closesAt === "" ? null : instantOf(closesAt, zone),
        walkIns,
      } as const);
}

/** What is sent of a form without problems. */
export const sessionBody = (typed: SessionTyped, zone: string): SessionBody => ({
  kind: typed.kind,
  titleAr: textOrNull(typed.titleAr),
  titleEn: textOrNull(typed.titleEn),
  descriptionAr: textOrNull(typed.descriptionAr),
  descriptionEn: textOrNull(typed.descriptionEn),
  placeAr: textOrNull(typed.placeAr),
  placeEn: textOrNull(typed.placeEn),
  speakers: namesIn(typed.speakers),
  startsAt: instantOf(typed.startsAt, zone),
  endsAt: instantOf(typed.endsAt, zone),
  ...doorOf(typed, zone),
  reminderMinutes: orNone(typed.reminderMinutes, SESSION_LIMITS.reminderMinutes.default),
  questId: typed.questId === "" ? null : typed.questId,
  points: orNone(typed.points, 0),
});

export type SessionField =
  | "title"
  | "description"
  | "place"
  | "speakers"
  | "startsAt"
  | "endsAt"
  | "access"
  | "seats"
  | "closesAt"
  | "reminderMinutes"
  | "points"
  | "questId";

export const titleMissing = ({ titleAr, titleEn }: SessionTyped): boolean =>
  titleAr.trim() === "" && titleEn.trim() === "";

/** Rules in the order they are read, the first broken one of a field being the one that is said. */
type Rule = readonly [broken: boolean, field: SessionField, says: MessageKey];

const broken = (rules: readonly Rule[]): Found<SessionField> =>
  rules.flatMap(([is, field, says]) => (is ? [[field, { says }] as const] : []));

function timeRules({ startsAt, endsAt }: SessionTyped, clock: EventClock): readonly Rule[] {
  const [starts, ends] = [isTime(startsAt), isTime(endsAt)];
  const length = between(startsAt, endsAt);
  const opens = localOf(clock.startsAt, clock.zone);
  const closes = localOf(clock.endsAt, clock.zone);
  const outside = starts && (startsAt < opens || startsAt >= closes);
  return [
    [!starts, "startsAt", "sessions.issue.startsAt"],
    [outside, "startsAt", "sessions.issue.outsideEvent"],
    [!ends, "endsAt", "sessions.issue.endsAt"],
    [starts && ends && length <= 0, "endsAt", "sessions.issue.endsAtBeforeStart"],
    [length > SESSION_LIMITS.maxHours * HOUR_MS, "endsAt", "sessions.issue.endsAtTooLong"],
    // A start outside the event takes its end along: it is said once.
    [ends && endsAt > closes && !outside, "endsAt", "sessions.issue.outsideEvent"],
  ];
}

const maybe = (field: SessionField, value: number, limits: Limits): Found<SessionField> =>
  Number.isNaN(value) ? NONE : range(field, value, limits);

/** What only a session with registration asks for. */
function doorFound(typed: SessionTyped): Found<SessionField> {
  const { access, seats, closesAt, startsAt, reminderMinutes } = typed;
  if (access === "open") {
    return NONE;
  }
  const late = closesAt !== "" && (!isTime(closesAt) || closesAt > startsAt);
  return [
    ...maybe("seats", seats, { min: 1, max: SESSION_LIMITS.seats }),
    ...broken([[late, "closesAt", "sessions.issue.closesAt"]]),
    ...maybe("reminderMinutes", reminderMinutes, SESSION_LIMITS.reminderMinutes),
  ];
}

/** What the form finds by itself, by the server's own rules: a title in one language is enough. */
export function sessionProblems(typed: SessionTyped, clock: EventClock): Problems<SessionField> {
  const names = namesIn(typed.speakers);
  const crowded =
    names.length > SESSION_LIMITS.speakers ||
    names.some((name) => name.length > SESSION_LIMITS.speakerName);
  return firstOfEach([
    ...broken([
      [titleMissing(typed), "title", "sessions.issue.title"],
      [crowded, "speakers", "sessions.issue.speakers"],
      ...timeRules(typed, clock),
    ]),
    ...doorFound(typed),
    ...maybe("points", typed.points, { min: 0, max: SESSION_LIMITS.points }),
  ]);
}

const FIELDS: Readonly<Record<string, SessionField>> = {
  title: "title",
  titleAr: "title",
  titleEn: "title",
  descriptionAr: "description",
  descriptionEn: "description",
  placeAr: "place",
  placeEn: "place",
  speakers: "speakers",
  startsAt: "startsAt",
  endsAt: "endsAt",
  access: "access",
  seats: "seats",
  closesAt: "closesAt",
  reminderMinutes: "reminderMinutes",
  points: "points",
  questId: "questId",
};

/** What the server refused, under the field it is about; undefined for what is about no field. */
export function refusedSession(body: unknown): Problems<SessionField> | undefined {
  const details = isRecord(body) && isRecord(body["details"]) ? body["details"] : {};
  switch (errorCodeOf(body)) {
    case "invalid_session": {
      const issue = String(details["issue"]);
      // `endsAt:before_start` is about the end.
      const field = FIELDS[issue.split(":", 1)[0] ?? ""];
      return field === undefined ? undefined : { [field]: { says: sessionIssueKey(issue) } };
    }
    case "session_seats_below":
      return { seats: { says: "error.sessionSeatsBelow" } };
    case "session_has_registrations":
      return { access: { says: "error.sessionHasRegistrations" } };
    default:
      return undefined;
  }
}
