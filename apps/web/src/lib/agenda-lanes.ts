import type { TeamSession } from "@questify/shared";
import { SHORTEST, type Timed } from "#src/lib/agenda-day.ts";

/** Where the sessions are: one lane for each stage or hall, and who stands beside whom in it. */

/** A place by its names. */
export type PlaceNames = Readonly<{ ar: string | null; en: string | null }>;

/** A lane by its key; `""` is the lane of what has no place yet. */
export type Lane = PlaceNames & Readonly<{ key: string }>;

const wordsOf = (name: string | null): string => (name ?? "").trim().toLocaleLowerCase("en");

const isNowhere = ({ ar, en }: PlaceNames): boolean => wordsOf(ar) === "" && wordsOf(en) === "";

/** The same place: one of its names is the same, whoever wrote the other one or left it out. */
export const samePlace = (one: PlaceNames, other: PlaceNames): boolean =>
  (wordsOf(one.ar) !== "" && wordsOf(one.ar) === wordsOf(other.ar)) ||
  (wordsOf(one.en) !== "" && wordsOf(one.en) === wordsOf(other.en));

export const placeOf = ({ placeAr, placeEn }: Pick<TeamSession, "placeAr" | "placeEn">) => ({
  ar: placeAr,
  en: placeEn,
});

/** Each place once, in the order they are first met, with both its names as soon as somebody wrote them. */
export function placesOf(names: readonly PlaceNames[]): readonly PlaceNames[] {
  const places: PlaceNames[] = [];
  for (const name of names) {
    const at = places.findIndex((place) => samePlace(place, name));
    const known = places[at];
    if (known !== undefined) {
      places[at] = { ar: known.ar ?? name.ar, en: known.en ?? name.en };
    } else if (!isNowhere(name)) {
      places.push({ ar: name.ar, en: name.en });
    }
  }
  return places;
}

export const placeKey = ({ ar, en }: PlaceNames): string => wordsOf(en) || wordsOf(ar);

/** What has no place yet stands in a lane of its own. */
const NOWHERE: Lane = { key: "", ar: null, en: null };

/** Up to this many places every day shows all of them, so an empty hall is seen as empty. */
const ALL_LANES = 6;

/** The lanes of a day: the agenda's places, or on a large ground those the day uses. */
export function lanesOf(
  sessions: readonly TeamSession[],
  timed: readonly Timed[],
): readonly Lane[] {
  const all = placesOf(sessions.map(placeOf));
  const today = timed.map(({ session }) => placeOf(session));
  const shown =
    all.length <= ALL_LANES
      ? all
      : all.filter((place) => today.some((one) => samePlace(place, one)));
  const lanes = shown.map((place) => ({ ...place, key: placeKey(place) }));
  return lanes.length === 0 || today.some(isNowhere) ? [...lanes, NOWHERE] : lanes;
}

/**
 * The place a lane stands for, with every name that is known of it: `places` may have one more than the sessions its key was
 * made of, from a pin on a map.
 */
export function placeOfLane(
  key: string,
  sessions: readonly TeamSession[],
  places: readonly PlaceNames[],
): PlaceNames | undefined {
  const lane = placesOf(sessions.map(placeOf)).find((place) => placeKey(place) === key);
  return lane && (places.find((place) => samePlace(place, lane)) ?? lane);
}

/** The lane a session stands in. */
export const laneOf = (lanes: readonly Lane[], session: TeamSession): number => {
  const place = placeOf(session);
  const at = lanes.findIndex((lane) => samePlace(lane, place));
  return at < 0 ? lanes.length - 1 : at;
};

/** The other sessions that are in the same place at the same time. */
export const clashesOf = (
  one: Pick<TeamSession, "startsAt" | "endsAt" | "placeAr" | "placeEn">,
  others: readonly TeamSession[],
): readonly TeamSession[] =>
  others.filter(
    (other) =>
      samePlace(placeOf(one), placeOf(other)) &&
      Date.parse(one.startsAt) < Date.parse(other.endsAt) &&
      Date.parse(other.startsAt) < Date.parse(one.endsAt),
  );

/** A session's own column inside its lane, and how many stand side by side there. */
export type Beside = Readonly<{ column: number; columns: number }>;

/**
 * Who stands beside whom in one lane: sessions that overlap share its width, the earlier one first. What follows a very
 * short one at once stands beside it too, because it is drawn longer than it is.
 */
export function columnsOf(lane: readonly Timed[]): ReadonlyMap<string, Beside> {
  const placed = new Map<string, Beside>();
  let group: Readonly<{ id: string; column: number }>[] = [];
  let ends: number[] = [];
  const close = () => {
    group.forEach(({ id, column }) => placed.set(id, { column, columns: ends.length }));
    group = [];
    ends = [];
  };
  for (const { session, from, to } of lane) {
    if (ends.every((end) => end <= from)) {
      close();
    }
    const free = ends.findIndex((end) => end <= from);
    const column = free < 0 ? ends.length : free;
    ends[column] = Math.max(to, from + SHORTEST);
    group.push({ id: session.id, column });
  }
  close();
  return placed;
}
