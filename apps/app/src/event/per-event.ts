import { useSyncExternalStore } from "react";

/** One thing the phone knows of each event: what it is, who is told when it changes, and how it is forgotten. */
export type PerEvent<T> = Readonly<{
  /** Notes what an answer said; `null` takes it away. */
  note: (eventId: string, value: T | null) => void;
  /** Taken as something is asked for: it notes the answer, unless somebody signed out while that was on its way. */
  asks: () => (eventId: string, value: T | null) => void;
  of: (eventId: string) => T | null;
  /** The same on the screen, drawn again whenever it changes. */
  use: (eventId: string) => T | null;
  /** At sign-out: the next person on this phone sees nothing of the last one's. */
  empty: () => void;
}>;

/** What a player has in each event, as the server last said it, for every screen at once and in memory only. */
export function perEvent<T>(): PerEvent<T> {
  const known = new Map<string, T>();
  const listeners = new Set<() => void>();
  let emptied = 0;
  const tell = () => {
    for (const listener of listeners) listener();
  };
  const of = (eventId: string): T | null => known.get(eventId) ?? null;
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  const note = (eventId: string, value: T | null) => {
    if (of(eventId) === value) return;
    if (value === null) known.delete(eventId);
    else known.set(eventId, value);
    tell();
  };
  return {
    note,
    asks: () => {
      const since = emptied;
      return (eventId, value) => {
        if (since === emptied) note(eventId, value);
      };
    },
    of,
    use: (eventId) => {
      const read = () => of(eventId);
      return useSyncExternalStore(subscribe, read, read);
    },
    empty: () => {
      emptied += 1;
      known.clear();
      tell();
    },
  };
}
