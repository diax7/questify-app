import { OWNER_KEY, type Session } from "#src/api/session.ts";
import type { KeyValueStore } from "#src/event/launch.ts";
import {
  fetchOperatorEvents,
  operatorEventOf,
  type OperatorEvent,
} from "#src/operator/operator-api.ts";

/**
 * The events this person staffs, as they were last read, so the way into operator mode stands on Home at once and also
 * without a connection (C-06). The list belongs to the person who is signed in: anyone else finds nothing in it.
 */
export const OPERATOR_EVENTS_KEY = "questify.operatorEvents";

type Book = Readonly<{ owner: string; events: readonly unknown[] }>;

const isBook = (value: unknown): value is Book =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as Book).owner === "string" &&
  Array.isArray((value as Book).events);

const ownerOf = (store: KeyValueStore): Promise<string | null> =>
  store.getItem(OWNER_KEY).catch(() => null);

/** The signed-in person's list on this phone, checked like a fresh answer; null when it holds none of theirs. */
export async function keptOperatorEvents(
  store: KeyValueStore,
): Promise<readonly OperatorEvent[] | null> {
  try {
    const kept: unknown = JSON.parse((await store.getItem(OPERATOR_EVENTS_KEY)) ?? "null");
    if (!isBook(kept) || kept.owner !== (await ownerOf(store))) return null;
    return kept.events.flatMap((row) => operatorEventOf(row) ?? []);
  } catch {
    // A broken copy is no copy.
    return null;
  }
}

/** Nothing is written for a phone nobody is signed in on, and a sign-out meanwhile takes what was written with it. */
async function keep(
  store: KeyValueStore,
  owner: string | null,
  events: readonly OperatorEvent[],
): Promise<void> {
  if (owner === null || owner !== (await ownerOf(store))) return;
  await store
    .setItem(OPERATOR_EVENTS_KEY, JSON.stringify({ owner, events }))
    .catch(() => undefined);
  if (owner !== (await ownerOf(store))) {
    await store.removeItem(OPERATOR_EVENTS_KEY).catch(() => undefined);
  }
}

/** Reads the list and keeps it for the next start. Null when it could not be read: that is never "no events". */
export async function loadOperatorEvents(
  session: Pick<Session, "request">,
  store: KeyValueStore,
): Promise<readonly OperatorEvent[] | null> {
  const owner = await ownerOf(store);
  const answer = await fetchOperatorEvents(session);
  if (answer.kind !== "events") return null;
  await keep(store, owner, answer.events);
  return answer.events;
}
