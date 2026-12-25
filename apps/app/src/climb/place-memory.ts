import { keptPerEvent } from "#src/event/kept-per-event.ts";

/**
 * The place this phone last showed its player in each event's ranking, so a player who has climbed since sees it happen
 * once. Only their own number: the ranking itself is never kept (ADR-870). It goes when they sign out.
 */
export const PLACES_KEY = "questify.places";

export type PlaceMemory = Readonly<{
  /** Undefined until the ranking was opened once with a place in it. */
  shown?: number;
}>;

export const {
  use: usePlaceMemory,
  empty: emptyShownPlaces,
  recall: recallPlace,
  change: notePlace,
} = keptPerEvent<PlaceMemory>(PLACES_KEY, ({ shown }) =>
  typeof shown === "number" && Number.isInteger(shown) && shown >= 1 ? { shown } : {},
);
