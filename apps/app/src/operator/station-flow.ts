import { isPlayerCode } from "#src/operator/station.ts";

/** A code held up is one scan: the camera reads it many times a second. It counts anew once it was gone this long. */
export const REPEAT_MS = 5_000;

/** A result stands at least this long: with the next phone already in the picture it would be gone before it was seen. */
export const HOLD_MS = 800;
/** "Not counted" stands longer: someone has to stop the person in front of them, who already walks on. */
export const LOST_HOLD_MS = 1_500;

/** The second half of a double tap. It was meant for the button that was there, not for what came in its place. */
export const DOUBLE_TAP_MS = 400;

/** A person stands there and waits: a scan that takes longer has not counted, and goes out again under its key. */
export const SCAN_LIMIT_MS = 6_000;

/** How long the key of an unanswered scan is used again: a queue has moved on by then, and a second visit counts anew. */
export const PENDING_MS = 10 * 60_000;

/** One code at one place: a station, a session's door, the prize desk. */
export type Scan = Readonly<{ code: string; place: string }>;
type Seen = Scan & Readonly<{ at: number }>;
type Unanswered = Seen & Readonly<{ key: string }>;

/** What operator mode remembers between two reads of the camera, for as long as it is open. */
export type ScanMemory = Readonly<{
  practice: boolean;
  /**
   * The codes of the last seconds, each with the moment it was last in the picture. Every code has its own window, so
   * two phones side by side, or a poster behind one, are one scan each and never take turns.
   */
  seen: readonly Seen[];
  /** Real scans the server never answered, each with the key it was sent under. */
  unanswered: readonly Unanswered[];
}>;

export const NOTHING_SEEN: ScanMemory = { practice: false, seen: [], unanswered: [] };

/** Whether both are the same code at the same place. */
export const same = (one: Scan, other: Scan): boolean =>
  one.code === other.code && one.place === other.place;

const without = <Kept extends Scan>(list: readonly Kept[], scan: Scan): readonly Kept[] =>
  list.filter((item) => !same(item, scan));

/**
 * What a read of the camera comes to: a code still held up (`repeat`), a read while another is being answered or a
 * result is still new (`busy`), something that cannot be a player's code (`invalid`), or a code to send (`send`).
 */
export type Admission = Readonly<{
  memory: ScanMemory;
  action: "repeat" | "busy" | "invalid" | "send";
}>;

/**
 * Takes a read into the memory (FR-923). A code keeps its one scan for as long as it stays in the picture: its window
 * slides with every read. A read that is turned away as `busy` is not remembered, so it has its turn a moment later.
 * Another mode starts afresh: a code still in front of the camera after practice is scanned again, for real.
 */
export function admit(
  memory: ScanMemory,
  read: Scan & Readonly<{ practice: boolean; now: number; busy: boolean }>,
): Admission {
  const { code, place, practice, now, busy } = read;
  const seen =
    memory.practice === practice ? memory.seen.filter(({ at }) => now - at < REPEAT_MS) : [];
  const known = seen.some((one) => same(one, read));
  if (!known && busy) return { memory: { ...memory, practice, seen }, action: "busy" };
  const next = { ...memory, practice, seen: [...without(seen, read), { code, place, at: now }] };
  if (known) return { memory: next, action: "repeat" };
  return { memory: next, action: isPlayerCode(code) ? "send" : "invalid" };
}

/**
 * The key a scan is sent under, and the memory with it. A real scan that got no answer goes out `again` under its first
 * key, so the server knows it as the same scan and never pays twice. A practice scan has no key and leaves the real ones
 * alone.
 */
export function keyFor(
  memory: ScanMemory,
  { code, place }: Scan,
  now: number,
  fresh: () => string,
): Readonly<{ memory: ScanMemory; key: string; again: boolean }> {
  if (memory.practice) return { memory, key: "", again: false };
  const waiting = memory.unanswered.filter(({ at }) => now - at < PENDING_MS);
  const scan = { code, place };
  const before = waiting.find((one) => same(one, scan));
  const key = before?.key ?? fresh();
  const unanswered = [...without(waiting, scan), { ...scan, key, at: now }];
  return { memory: { ...memory, unanswered }, key, again: before !== undefined };
}

/** The server has decided: the key of this real scan is done with. */
export const settled = (memory: ScanMemory, scan: Scan): ScanMemory => ({
  ...memory,
  unanswered: without(memory.unanswered, scan),
});

/** Nothing was decided: the same code may be scanned again at once. */
export const forget = (memory: ScanMemory, scan: Scan): ScanMemory => ({
  ...memory,
  seen: without(memory.seen, scan),
});

/** This code is dealt with: for as long as it stays in the picture it is no new scan. */
export const dealtWith = (memory: ScanMemory, { code, place }: Scan, now: number): ScanMemory => ({
  ...memory,
  seen: [...without(memory.seen, { code, place }), { code, place, at: now }],
});
