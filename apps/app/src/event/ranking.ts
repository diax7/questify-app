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

/** The medal lies on the edge of a block, and hangs so far down over it. */
export const MEDAL = 30;
export const MEDAL_OVER = 10;
const FACE_LEAST = 40;
const FACE_MOST = 78;
/** The faces beside the first are a little smaller. */
const BESIDE = 0.84;

/**
 * What stands on a block under the medal: the number of the place, a name over one line or two, the score, and the air at
 * the foot; and how much higher than the third the second and the first stand.
 */
type Words = Readonly<{
  place: number;
  name: readonly [one: number, two: number];
  score: number;
  foot: number;
  second: number;
  first: number;
}>;
const ROOMY: Words = { place: 27, name: [20, 38], score: 20, foot: 9, second: 9, first: 22 };
const LOW: Words = { place: 18, name: [18, 32], score: 18, foot: 6, second: 7, first: 16 };

export type PodiumMetrics = Readonly<{
  /** How wide the face of the first is, and of the two beside it. */
  first: number;
  beside: number;
  /** The second, the first and the third block. */
  blocks: readonly [number, number, number];
  /** How high the place's number, the room for a name and the line of the score are, and the air under them. */
  place: number;
  name: number;
  score: number;
  foot: number;
}>;

/** A podium with these words; `face` is what is left for the face of the first. */
function laidOut(height: number, words: Words, lines: 1 | 2, scored: boolean, scale: number) {
  const { place, name, score, foot, second, first } = words;
  const large = (line: number) => Math.round(line * scale);
  const parts = { place: large(place), name: large(name[lines - 1] ?? 0) };
  const line = scored ? large(score) : 0;
  const third = MEDAL_OVER + parts.place + parts.name + line + foot;
  const blocks = [third + second, third + first, third] as const;
  return { ...parts, score: line, foot, blocks, face: Math.round(height - third - first) };
}

/**
 * The parts of a podium of this height. A block is as high as the words on it, and the faces take what is left over the
 * highest, up to their full size; where they would not reach it, the words stand closer. `lines` is how many the names
 * need: with too little room for two, a name is written smaller in one. Only the largest text on the smallest phone leaves
 * the number to the medal. `scale` is the phone's text size.
 */
export function podiumMetrics(
  height: number,
  withScore: boolean,
  { scale = 1, lines = 1 }: Readonly<{ scale?: number; lines?: 1 | 2 }> = {},
): PodiumMetrics {
  const laid = (words: Words, many: 1 | 2) => laidOut(height, words, many, withScore, scale);
  const roomy = laid(ROOMY, lines);
  const low = [laid(LOW, lines), laid(LOW, 1), laid({ ...LOW, place: 0 }, 1)];
  const { face, ...parts } =
    roomy.face >= FACE_MOST
      ? roomy
      : (low.find((one) => one.face >= FACE_LEAST) ?? low.at(-1) ?? roomy);
  const first = clamp(face, FACE_LEAST, FACE_MOST);
  return { ...parts, first, beside: Math.round(first * BESIDE) };
}
