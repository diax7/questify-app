import { keptPerEvent } from "#src/event/kept-per-event.ts";
import type { KeyValueStore } from "#src/event/launch.ts";

/**
 * What this phone has told its player about each event already, so every card comes once. It is this player's alone and
 * goes when they sign out.
 */
export const CARDS_KEY = "questify.cards";

export type ToldCards = Readonly<{
  /** The news told, by the keys of `live-card.ts`; undefined until what had happened before this phone came is noted. */
  told?: readonly string[];
  /** The live polls their player has seen, by quest: they wait on Home and on the trail, and come no more by themselves. */
  seen?: readonly string[];
}>;

/** Far more than an event has cards at a time, so nothing that still runs is told twice. */
const MOST = 200;

const idsOf = (value: unknown): readonly string[] | undefined =>
  Array.isArray(value) ? value.filter((id) => typeof id === "string") : undefined;

const cards = keptPerEvent<ToldCards>(CARDS_KEY, (kept) => {
  const [told, seen] = [idsOf(kept["told"]), idsOf(kept["seen"])];
  return { ...(told === undefined ? {} : { told }), ...(seen === undefined ? {} : { seen }) };
});
export const { use: useToldCards, empty: emptyToldCards, recall: recallToldCards } = cards;

const withLatest = (ids: readonly string[] = [], latest: readonly string[]): readonly string[] =>
  [...ids.filter((id) => !latest.includes(id)), ...latest].slice(-MOST);

/** Notes news that need not be told any more. */
export async function noteTold(
  store: KeyValueStore,
  eventId: string,
  keys: readonly string[],
): Promise<void> {
  await recallToldCards(store, eventId);
  await cards.change(store, eventId, { told: withLatest(cards.of(eventId)?.told, keys) });
}

/** Notes that the player has seen these live polls, on their card or on their quest's page. */
export async function noteSeenPolls(
  store: KeyValueStore,
  eventId: string,
  questIds: readonly string[],
): Promise<void> {
  await recallToldCards(store, eventId);
  await cards.change(store, eventId, { seen: withLatest(cards.of(eventId)?.seen, questIds) });
}
