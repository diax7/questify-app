import { isFree } from "#src/event/next-stop.ts";
import type { Quest, QuestsView } from "#src/event/quests-api.ts";

const SHOWN = 2;

/**
 * The quests a player could do now besides those Home names already: the next one, one the organizer put forward, and those
 * that run for a short while, which stand under "Happening now".
 */
export function alsoOpen(view: QuestsView | null, named: readonly string[]): readonly Quest[] {
  if (view === null) return [];
  return view.categories
    .flatMap((category) => category.quests)
    .filter((quest) => isFree(quest) && quest.flash === null && !named.includes(quest.id))
    .slice(0, SHOWN);
}
