import type { KeyValueStore } from "#src/event/launch.ts";
import { perEvent } from "#src/event/per-event.ts";

/** Few people are in more events than this at a time. */
const MOST = 6;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Everything kept under a key, or nothing for what cannot be read. */
async function readAll(store: KeyValueStore, key: string): Promise<Record<string, unknown>> {
  try {
    const kept: unknown = JSON.parse((await store.getItem(key)) ?? "{}");
    return isRecord(kept) ? kept : {};
  } catch {
    return {};
  }
}

/**
 * What this phone remembers of each event for its player: on the screen at once, and under one key on the phone for the
 * events it changed in last. `read` makes sense of what was kept, field by field; on the first visit that is nothing.
 * It belongs to one player, so its key stands in `PLAYER_KEYS` and `empty` runs when they sign out.
 */
export function keptPerEvent<T extends object>(
  key: string,
  read: (kept: Readonly<Record<string, unknown>>) => Partial<T>,
) {
  const { note, of, use, empty } = perEvent<Partial<T>>();
  /** Brings what is kept of an event to the screen; what the screen already knows is newer and stays. */
  const recall = async (store: KeyValueStore, eventId: string): Promise<void> => {
    if (of(eventId) !== null) return;
    const kept = (await readAll(store, key))[eventId];
    if (of(eventId) === null) note(eventId, read(isRecord(kept) ? kept : {}));
  };
  /** The last change on its way to the phone. */
  let last: Promise<void> = Promise.resolve();
  const write = async (store: KeyValueStore, eventId: string): Promise<void> => {
    const { [eventId]: _before, ...others } = await readAll(store, key);
    // As it is by now; after a sign-out there is nothing left to keep.
    const memory = of(eventId);
    if (memory === null) return;
    const kept = [...Object.entries(others).slice(1 - MOST), [eventId, memory] as const];
    await store.setItem(key, JSON.stringify(Object.fromEntries(kept))).catch(() => undefined);
  };
  return {
    of,
    /** Null until the phone has looked. */
    use,
    empty,
    recall,
    /**
     * Notes something new about an event beside what is known of it. One change is written after the other: of two at once
     * the phone would keep only one.
     */
    change: (store: KeyValueStore, eventId: string, news: Partial<T>): Promise<void> => {
      note(eventId, { ...of(eventId), ...news });
      last = last.then(() => write(store, eventId));
      return last;
    },
  };
}
