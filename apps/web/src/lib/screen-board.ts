import type { RankingRow } from "#src/lib/big-screen.ts";

/**
 * What changed on the big screen's ranking between two answers (audit of the console and the public pages, spec (g)):
 * who moved, for the mark beside the row, and the one thing worth saying in the live line. It is worked out here, from
 * the answers alone, and it only ever says what the ranking already shows: never what a person just finished (ADR-855).
 */

/** A change stays marked, and its sentence stays up, for this long. */
export const CHANGE_MS = 20_000;
/** A sentence stays up at least this long before a lesser one takes its place, so a hall can read it. */
export const MOMENT_MIN_MS = 6000;

export type Mark = "up" | "down";
type Marked = Readonly<{ mark: Mark; until: number }>;

/** What the live line says: a new leader, a new name in the top ten, or a climb to a better place. */
export type Moment = Readonly<{
  kind: "leads" | "top" | "climb";
  username: string;
  place: number;
  since: number;
}>;

/** The ranking the screen last showed, with what changed on the way to it. Usernames are the players' own keys. */
export type Board = Readonly<{
  rows: readonly RankingRow[];
  marks: Readonly<Record<string, Marked>>;
  moment: Moment | null;
}>;

type Places = ReadonlyMap<string, number>;

const placesOf = (rows: readonly RankingRow[]): Places =>
  new Map(rows.map((row, index) => [row.username, index]));

/** How many places a row climbed since the last answer; a new name climbed from just under the board. */
const climbed = (before: Places, row: RankingRow, index: number): number =>
  (before.get(row.username) ?? before.size) - index;

function marksOf(before: Board, rows: readonly RankingRow[], now: number): Board["marks"] {
  const places = placesOf(before.rows);
  const marks: Record<string, Marked> = {};
  for (const [index, row] of rows.entries()) {
    const isNew = !places.has(row.username);
    const by = climbed(places, row, index);
    const kept = before.marks[row.username];
    if (isNew || by > 0) {
      marks[row.username] = { mark: "up", until: now + CHANGE_MS };
    } else if (by < 0) {
      marks[row.username] = { mark: "down", until: now + CHANGE_MS };
    } else if (kept !== undefined && kept.until > now) {
      marks[row.username] = kept;
    }
  }
  return marks;
}

/** The most telling change between two answers, or null when nobody gained a place. */
function momentOf(before: Places, rows: readonly RankingRow[], now: number): Moment | null {
  const said = (kind: Moment["kind"], row: RankingRow): Moment => ({
    kind,
    username: row.username,
    place: row.place,
    since: now,
  });
  const [leader] = rows;
  if (leader !== undefined && before.get(leader.username) !== 0) {
    return said("leads", leader);
  }
  const entered = rows.find((row) => !before.has(row.username));
  if (entered !== undefined) {
    return said("top", entered);
  }
  const moves = rows.map((row, index) => ({ row, by: climbed(before, row, index) }));
  const best = moves.toSorted((a, b) => b.by - a.by)[0];
  return best !== undefined && best.by > 0 ? said("climb", best.row) : null;
}

/** Whether what the line said is still true on these rows and has not been up for its whole time. */
function stillTrue(moment: Moment, rows: readonly RankingRow[], now: number): boolean {
  const index = rows.findIndex((row) => row.username === moment.username);
  const row = rows[index];
  if (row === undefined || now - moment.since >= CHANGE_MS) {
    return false;
  }
  return (
    moment.kind === "top" || (moment.kind === "leads" ? index === 0 : row.place === moment.place)
  );
}

/** The sentence to show: the new one, unless one that is still true went up a moment ago and matters as much. */
function nextMoment(kept: Moment | null, fresh: Moment | null, now: number): Moment | null {
  if (kept === null || fresh === null) {
    return fresh ?? kept;
  }
  return fresh.kind === "leads" || now - kept.since >= MOMENT_MIN_MS ? fresh : kept;
}

/**
 * The board after an answer. The first answer marks nothing and says nothing: nobody has moved in front of the hall yet,
 * and an empty board filling up is a start, not ten climbs.
 */
export function nextBoard(before: Board | null, rows: readonly RankingRow[], now: number): Board {
  if (before === null || before.rows.length === 0) {
    return { rows, marks: {}, moment: null };
  }
  const kept = before.moment !== null && stillTrue(before.moment, rows, now) ? before.moment : null;
  const fresh = momentOf(placesOf(before.rows), rows, now);
  return { rows, marks: marksOf(before, rows, now), moment: nextMoment(kept, fresh, now) };
}
