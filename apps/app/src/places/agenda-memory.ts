import type { MemberSession } from "@questify/shared";
import { keptPerEvent } from "#src/event/kept-per-event.ts";

/**
 * When and where this phone last showed each session, so that a player who comes back is told of one that has moved. It
 * is this player's alone and goes when they sign out.
 */
export const AGENDAS_KEY = "questify.agendas";

type Place = Readonly<{ ar: string; en: string }>;
type Seen = Readonly<{ at: string; place: Place }>;
export type Remembered = Readonly<Record<string, Seen>>;
/** What is new about a session since then. */
export type Moved = "time" | "place";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const wordOf = (value: unknown): string => (typeof value === "string" ? value : "");

function seenIn(kept: unknown): Remembered {
  if (!isRecord(kept)) return {};
  return Object.fromEntries(
    Object.entries(kept).flatMap(([id, one]) => {
      if (!isRecord(one) || typeof one["at"] !== "string") return [];
      const place = isRecord(one["place"]) ? one["place"] : {};
      return [
        [
          id,
          { at: one["at"], place: { ar: wordOf(place["ar"]), en: wordOf(place["en"]) } },
        ] as const,
      ];
    }),
  );
}

export const {
  use: useAgendaMemory,
  empty: emptyAgendas,
  recall: recallAgenda,
  change: noteAgenda,
} = keptPerEvent<Readonly<{ seen: Remembered }>>(AGENDAS_KEY, ({ seen }) =>
  seen === undefined ? {} : { seen: seenIn(seen) },
);

/** What is kept of an agenda. */
export const remembered = (sessions: readonly MemberSession[]): Remembered =>
  Object.fromEntries(
    sessions.map(({ id, startsAt, place }) => [
      id,
      { at: startsAt, place: { ar: place.ar ?? "", en: place.en ?? "" } },
    ]),
  );

/** A name that was only added in the other language is no other place. */
const elsewhere = (before: Place, after: Place): boolean =>
  (["ar", "en"] as const).some((language) => {
    const was = before[language];
    return was !== "" && was !== after[language];
  });

/** The sessions that begin at another time, or are somewhere else, than this phone last showed. */
export function movedSince(
  before: Remembered,
  sessions: readonly MemberSession[],
): Readonly<Record<string, Moved>> {
  const news: Record<string, Moved> = {};
  for (const [id, { at, place }] of Object.entries(remembered(sessions))) {
    const was = before[id];
    if (was === undefined) continue;
    if (Date.parse(was.at) !== Date.parse(at)) news[id] = "time";
    else if (elsewhere(was.place, place)) news[id] = "place";
  }
  return news;
}
