import { OWNER_KEY } from "#src/api/session.ts";
import type { KeyValueStore } from "#src/event/launch.ts";
import type { Bilingual } from "#src/i18n/text.ts";
import {
  isText,
  operatorEventOf,
  type OperatorEvent,
  type Station,
} from "#src/operator/operator-api.ts";

/** The station an operator picked, by quest, with its name in both languages. */
export type PickedStation = Readonly<{ questId: string; title: Bilingual }>;

/** What operator mode opens with before the server has answered: the event, and the station of the last shift. */
export type Shift = Readonly<{ event: OperatorEvent | null; station: PickedStation | null }>;

/**
 * The last shifts on this phone, so operator mode opens at once and without a connection (PG-32). They belong to the
 * person who is signed in: anyone else finds nothing, and the server still decides what an operator may do.
 */
export const SHIFTS_KEY = "questify.shifts";

/** Few people work at more events than this at a time. */
const MOST = 3;

type Kept = Readonly<{ at: number; shift: unknown }>;
type Book = Readonly<{ owner: string; shifts: Readonly<Record<string, Kept>> }>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isKept = (entry: [string, unknown]): entry is [string, Kept] =>
  isRecord(entry[1]) && typeof entry[1]["at"] === "number";

/** The signed-in person's own shifts; an unreadable or someone else's book is an empty one. */
async function readBook(store: KeyValueStore): Promise<Book | undefined> {
  const owner = await store.getItem(OWNER_KEY).catch(() => null);
  if (owner === null) return undefined;
  try {
    const book: unknown = JSON.parse((await store.getItem(SHIFTS_KEY)) ?? "null");
    if (isRecord(book) && book["owner"] === owner && isRecord(book["shifts"])) {
      return { owner, shifts: Object.fromEntries(Object.entries(book["shifts"]).filter(isKept)) };
    }
  } catch {
    // A broken book is written anew.
  }
  return { owner, shifts: {} };
}

const stationOf = (value: unknown): PickedStation | null =>
  isRecord(value) && typeof value["questId"] === "string" && isText(value["title"])
    ? { questId: value["questId"], title: value["title"] }
    : null;

/** Checked like a fresh answer: this build may be newer than what it kept. */
function shiftOf(value: unknown): Shift {
  const shift = isRecord(value) ? value : {};
  return { event: operatorEventOf(shift["event"]) ?? null, station: stationOf(shift["station"]) };
}

export async function keptShift(store: KeyValueStore, eventId: string): Promise<Shift> {
  return shiftOf((await readBook(store))?.shifts[eventId]?.shift);
}

/** Every write waits for the one before it: the event and the station change at the same moment, and neither is lost. */
let turn: Promise<unknown> = Promise.resolve();

function write(
  store: KeyValueStore,
  change: (shifts: Book["shifts"]) => Book["shifts"],
): Promise<void> {
  const step = async () => {
    const book = await readBook(store);
    // Nobody is signed in any more: the phone keeps nothing.
    if (book === undefined) return;
    const shifts = change(book.shifts);
    await store.setItem(SHIFTS_KEY, JSON.stringify({ ...book, shifts })).catch(() => undefined);
  };
  const next = turn.then(step);
  turn = next.catch(() => undefined);
  return next;
}

/** Keeps what changed about a shift; those looked at longest ago make room. */
export function keepShift(
  store: KeyValueStore,
  eventId: string,
  change: Partial<Shift>,
  now: number,
): Promise<void> {
  return write(store, ({ [eventId]: before, ...others }) => {
    const newest = Object.entries(others)
      .sort(([, a], [, b]) => b.at - a.at)
      .slice(0, MOST - 1);
    const shift = { ...shiftOf(before?.shift), ...change };
    return { ...Object.fromEntries(newest), [eventId]: { at: now, shift } };
  });
}

/** The person is no longer an operator there. */
export const dropShift = (store: KeyValueStore, eventId: string): Promise<void> =>
  write(store, ({ [eventId]: _gone, ...others }) => others);

const pickOf = ({ questId, title }: Station): PickedStation => ({ questId, title });

/**
 * The station to stand at after a list was read: the picked one with its present name. The only one there is needs no
 * picking, but it never takes the place of a picked one that is gone (null): the next scan would complete a quest nobody
 * chose.
 */
export function stationAfter(
  list: readonly Station[],
  station: PickedStation | null,
): PickedStation | null {
  if (station === null) {
    const [only, ...others] = list;
    return only === undefined || others.length > 0 ? null : pickOf(only);
  }
  const now = list.find(({ questId }) => questId === station.questId);
  if (now === undefined) return null;
  const same = station.title.ar === now.title.ar && station.title.en === now.title.en;
  return same ? station : pickOf(now);
}
