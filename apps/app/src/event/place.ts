import { perEvent } from "#src/event/per-event.ts";

/**
 * A player's place in each event's ranking, as the server last said it, so a finished quest can show where they stood
 * before: "#9 → #6" (ADR-845). The ranking's answer notes it, and so does whatever paid; `null` for somebody not ranked.
 */
export const { note: noteRank, of: rankOf, empty: emptyPlaces } = perEvent<number>();
