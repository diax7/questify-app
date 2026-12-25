import { toLocalInput, withArabicComma, type Language, type MemberSession } from "@questify/shared";
import { sessionTime } from "#src/event/agenda.ts";

/** The sessions that begin on one day of the event, earliest first. */
export type Day = Readonly<{ day: string; sessions: readonly MemberSession[] }>;

/** The calendar day of an instant in the event's zone: "2026-12-24". */
export const dayOf = (instant: string | number, zone: string): string =>
  toLocalInput(new Date(instant), zone).slice(0, 10);

const startOf = ({ startsAt }: MemberSession): number => Date.parse(startsAt);
const endOf = ({ endsAt }: MemberSession): number => Date.parse(endsAt);

/** The agenda day by day. */
export function daysOf(sessions: readonly MemberSession[], zone: string): readonly Day[] {
  const days = new Map<string, MemberSession[]>();
  for (const session of [...sessions].sort((one, other) => startOf(one) - startOf(other))) {
    const day = dayOf(session.startsAt, zone);
    days.set(day, [...(days.get(day) ?? []), session]);
  }
  return [...days].map(([day, its]) => ({ day, sessions: its }));
}

/** The day somebody wants to see first: the one of the next session that is not over yet, else the last one. */
export const dayToShow = (days: readonly Day[], now: number): string | undefined =>
  (days.find(({ sessions }) => sessions.some((session) => endOf(session) > now)) ?? days.at(-1))
    ?.day;

/** The hour a session begins at, in the event's zone: "17:30". */
const hourOf = (session: MemberSession, zone: string): string =>
  toLocalInput(new Date(startOf(session)), zone).slice(11);

/** Before it, in it, after it. */
export type Phase = "past" | "now" | "later";

export function phaseOf(session: MemberSession, now: number): Phase {
  if (endOf(session) <= now) return "past";
  return startOf(session) <= now ? "now" : "later";
}

/** One session on the line of hours. */
export type Stop = Readonly<{
  session: MemberSession;
  phase: Phase;
  /** Its hour, unless the one over it began at the same time. */
  hour: string | null;
  /** Minutes without anything between the sessions before it and this one. */
  gap: number;
  /** The lamp post of this moment stands before it: nothing is on, and this one is next. */
  lamp: boolean;
}>;

const MINUTE = 60_000;

/** A day as a line of hours. `today` is whether the lamp post of this moment belongs on it. */
export function lineOf(
  { sessions }: Day,
  { now, zone, today }: Readonly<{ now: number; zone: string; today: boolean }>,
): readonly Stop[] {
  const runs = sessions.some((session) => phaseOf(session, now) === "now");
  const next = sessions.find((session) => phaseOf(session, now) === "later");
  let until = Number.POSITIVE_INFINITY;
  return sessions.map((session, index) => {
    const starts = startOf(session);
    const hour = hourOf(session, zone);
    const before = sessions[index - 1];
    const gap = Math.max(0, Math.round((starts - until) / MINUTE));
    until = Math.max(index === 0 ? 0 : until, endOf(session));
    return {
      session,
      phase: phaseOf(session, now),
      hour: before !== undefined && hourOf(before, zone) === hour ? null : hour,
      gap,
      lamp: today && !runs && session === next,
    };
  });
}

/** How long a session takes, in minutes. */
export const minutesOf = (session: MemberSession): number =>
  Math.round((endOf(session) - startOf(session)) / MINUTE);

const LOCALES: Readonly<Record<Language, string>> = { ar: "ar-u-ca-gregory-nu-latn", en: "en-GB" };

const inWords = (day: string, language: Language, how: Intl.DateTimeFormatOptions): string =>
  withArabicComma(
    new Intl.DateTimeFormat(LOCALES[language], { timeZone: "UTC", ...how }).format(
      new Date(`${day}T12:00:00Z`),
    ),
    language,
  );

/** A day on its tab: "Thu 24". */
export const dayName = (day: string, language: Language): string =>
  inWords(day, language, { weekday: "short", day: "numeric" });

/** A day in full: "Thursday 24 December". */
export const dayTitle = (day: string, language: Language): string =>
  inWords(day, language, { weekday: "long", day: "numeric", month: "long" });

/** When a session is, for its own page: its day, and under it from when until when. */
export function sessionWhen(session: MemberSession, zone: string, language: Language) {
  const { day, hours } = sessionTime(session, zone, language);
  return { title: hours, note: dayTitle(day, language) };
}

/** The agenda once a seat has been taken or given back, before it has been read again. */
export const withSeat = (
  sessions: readonly MemberSession[],
  id: string,
  held: boolean,
): readonly MemberSession[] =>
  sessions.map((session) =>
    session.id === id
      ? {
          ...session,
          registered: held,
          cancellable: held,
          status: held ? "registered" : "available",
          seatsLeft: session.seatsLeft === null ? null : session.seatsLeft + (held ? -1 : 1),
        }
      : session,
  );
