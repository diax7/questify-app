import { joinList, shownName, type Language, type NameDisplay } from "@questify/shared";
import type { RankRow, Ranking } from "#src/event/home-api.ts";
import type { Translate } from "#src/i18n/words.ts";

/** A row to draw, with how the event names players (FR-1842) so the row and its spoken label agree. */
export type ShownRow = RankRow & Readonly<{ key: string; names: NameDisplay }>;

/** A player keeps one key wherever they stand, so a row that moves is seen moving. A hidden one has only their place. */
const keyOf = (row: Pick<RankRow, "rank" | "username" | "hidden">): string =>
  row.hidden ? `hidden:${row.rank}` : row.username;

/**
 * What the ranking shows (FR-601, FR-602): the top rows as given (up to 10, none invented), then the player's own row
 * as an 11th row only when they are ranked but not among them. A player without points gets no row.
 */
export function rankingRows(ranking: Ranking): readonly ShownRow[] {
  const { names, me } = ranking;
  const own = ranking.rows.some((row) => row.isMe) ? null : me;
  const rows =
    own === null ? ranking.rows : [...ranking.rows, { ...own, isMe: true, hidden: false }];
  return rows.map((row) => ({ ...row, key: keyOf(row), names }));
}

/**
 * How a row names its player (FR-1842): the username, the full name, or the full name and then the username. A full name
 * the server did not send is never drawn. Null for a player the reader blocked (FR-1415).
 */
export function rowNames(
  row: Pick<ShownRow, "username" | "fullName" | "names" | "hidden">,
): Readonly<{ first: string; second: string | null }> | null {
  if (row.hidden) return null;
  const handle = `@${row.username}`;
  const { fullName, showUsername } = shownName(row.fullName, row.names);
  return fullName === null
    ? { first: handle, second: null }
    : { first: fullName, second: showUsername ? handle : null };
}

/** A row's spoken label with the player's level at its end (T-404d); a row without a level reads as it did. */
export function withLevel(
  label: string,
  level: number | undefined,
  t: Translate,
  language: Language,
): string {
  return level === undefined ? label : joinList([label, t("level.number", { level })], language);
}

/** The tallest a row of a ranking grows on a big phone. */
export const MAX_ROW_HEIGHT = 56;

/** The podium in a card on Home. */
export const PODIUM_MAX = 164;

const clamp = (value: number, low: number, high: number): number =>
  Math.max(low, Math.min(high, value));

/** The podium's three places in the order they stand: second, first, third (a missing place is undefined). */
export function podiumPlaces(top: readonly ShownRow[]): readonly (ShownRow | undefined)[] {
  return [top[1], top[0], top[2]];
}

/** The medal on the edge of a block, half of it over the words. */
export const MEDAL = 30;
/** One line of a name, one of a score, and what half the medal and the air take around them. */
const NAME_LINE = 20;
const SCORE_LINE = 20;
const AROUND = 24;
/** How much higher than the third the second and the first stand. */
const SECOND = 9;
const FIRST = 22;
const FACE_LEAST = 40;
const FACE_MOST = 78;
/** The faces beside the first are a little smaller. */
const BESIDE = 0.84;

export type PodiumMetrics = Readonly<{
  /** How wide the face of the first is, and of the two beside it. */
  first: number;
  beside: number;
  /** The second, the first and the third block. */
  blocks: readonly [number, number, number];
  /** How high the room for a name is on each of them. */
  name: number;
}>;

/**
 * The parts of a podium of this height. A block is as high as the words on it, and the faces take what is left over the
 * highest. The names get a second line where the faces keep their size, and also where one of them is `long`: then the
 * faces are smaller. `scale` is the phone's text size.
 */
export function podiumMetrics(
  height: number,
  withScore: boolean,
  { scale = 1, long = false }: Readonly<{ scale?: number; long?: boolean }> = {},
): PodiumMetrics {
  const nameOf = (lines: number) => Math.round(NAME_LINE * lines * scale);
  const lowest = (lines: number) =>
    AROUND + nameOf(lines) + (withScore ? Math.round(SCORE_LINE * scale) : 0);
  const lines = height - lowest(2) - FIRST >= (long ? FACE_LEAST : FACE_MOST) ? 2 : 1;
  const third = lowest(lines);
  const first = clamp(Math.round(height - third - FIRST), FACE_LEAST, FACE_MOST);
  return {
    first,
    beside: Math.round(first * BESIDE),
    blocks: [third + SECOND, third + FIRST, third],
    name: nameOf(lines),
  };
}
