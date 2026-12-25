import { useSyncExternalStore } from "react";

/** One thing the phone knows of each event: what it is, who is told when it changes, and how it is forgotten. */
export type PerEvent<T> = Readonly<{
  /** Notes what is true from now on, such as what a payment just left; `null` takes it away. */
  note: (eventId: string, value: T | null) => void;
  /**
   * Taken as something is asked for: it notes the answer, unless something newer is known by then, noted meanwhile or
   * brought by a later question, or somebody signed out while it was on its way.
   */
  asks: () => (eventId: string, value: T | null) => void;
  /** What the phone kept from an earlier visit: it stands until the server has said anything. */
  recall: (eventId: string, value: T | null) => void;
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
  /** How new each event's value is: the turn in which it was asked for, or came by itself. */
  const newest = new Map<string, number>();
  let turn = 0;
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
  const put = (eventId: string, value: T | null) => {
    if (of(eventId) === value) return;
    if (value === null) known.delete(eventId);
    else known.set(eventId, value);
    tell();
  };
  const putAt = (at: number, eventId: string, value: T | null) => {
    if (at < emptied || at < (newest.get(eventId) ?? 0)) return;
    newest.set(eventId, at);
    put(eventId, value);
  };
  return {
    note: (eventId, value) => putAt(++turn, eventId, value),
    asks: () => {
      const asked = ++turn;
      return (eventId, value) => putAt(asked, eventId, value);
    },
    recall: (eventId, value) => {
      if (!newest.has(eventId)) put(eventId, value);
    },
    of,
    use: (eventId) => {
      const read = () => of(eventId);
      return useSyncExternalStore(subscribe, read, read);
    },
    empty: () => {
      emptied = ++turn;
      newest.clear();
      known.clear();
      tell();
    },
  };
}
