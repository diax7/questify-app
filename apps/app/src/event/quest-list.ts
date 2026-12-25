import { perEvent } from "#src/event/per-event.ts";
import type { QuestsView } from "#src/event/quests-api.ts";

/**
 * The last quest list of each event, so a second look at the trail stands there at once, and a finished quest finds its
 * name, its stage and the next one in it (ADR-845). `fetchQuests` notes every good answer here itself, and takes the list
 * out once the event is no longer the player's.
 */
export const {
  note: noteQuests,
  asks: askQuests,
  of: questsOf,
  use: useQuestList,
  empty: emptyQuestLists,
} = perEvent<QuestsView>();

let turns = 0;
/** The turn of what each event's list says now. */
const newest = new Map<string, number>();

/**
 * Takes a turn at the moment something is asked for, and gives what notes its answer: one that was overtaken is dropped.
 * Many screens read the list at the same moments, and a list that was asked for before a quest was finished must not put
 * its lantern out again.
 */
export function inTurn(eventId: string): (view: QuestsView | null) => void {
  turns += 1;
  const turn = turns;
  const note = askQuests();
  return (view) => {
    if (turn < (newest.get(eventId) ?? 0)) return;
    newest.set(eventId, turn);
    note(eventId, view);
  };
}
