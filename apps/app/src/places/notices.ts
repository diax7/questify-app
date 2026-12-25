import { toLocalInput, type InfoSection, type Language } from "@questify/shared";
import { startText } from "#src/event/when.ts";

/** The sections of the event's page that are one line each. */
const LINES: ReadonlySet<InfoSection> = new Set(["venue", "when", "schedule", "rules"]);

/**
 * What hangs on the event's board, in the organizer's order: lines that follow each other share one paper, everything else
 * has a paper of its own.
 */
export function papersOf(sections: readonly InfoSection[]): readonly (readonly InfoSection[])[] {
  const papers: InfoSection[][] = [];
  for (const section of sections) {
    const last = papers.at(-1);
    const joins = LINES.has(section) && last?.[0] !== undefined && LINES.has(last[0]);
    if (joins) last?.push(section);
    else papers.push([section]);
  }
  return papers;
}

type Days = Readonly<{ startsAt: string | null; endsAt: string | null; timezone: string }>;

/**
 * When the event begins and until when it runs, in its own zone. An end on the day it begins, as people see it, is the hour
 * alone: "Fri 25 Dec, 18:00" until "23:00".
 */
export function whenLines({ startsAt, endsAt, timezone }: Days, language: Language) {
  const dayOf = (at: string) => toLocalInput(new Date(at), timezone).slice(0, 10);
  const start = startsAt === null ? null : startText(startsAt, timezone, language);
  if (endsAt === null) return { start, end: null };
  const sameDay = startsAt !== null && dayOf(startsAt) === dayOf(endsAt);
  const end = sameDay
    ? toLocalInput(new Date(endsAt), timezone).slice(11)
    : startText(endsAt, timezone, language);
  return { start, end };
}
