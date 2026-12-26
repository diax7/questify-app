import { isLit } from "#src/event/lantern.ts";
import { findQuest, type Category, type Quest, type QuestsView } from "#src/event/quests-api.ts";

/** Open, and something the player can do now: no answer of theirs in review, and not every meeting of the day had. */
export const isFree = (quest: Quest): boolean =>
  quest.state === "open" &&
  quest.waiting === 0 &&
  (quest.meet === null || quest.meet.today < quest.meet.dailyCap);

const endOf = (quest: Quest): number =>
  quest.flash === null ? Number.POSITIVE_INFINITY : Date.parse(quest.flash.closesAt);

/** The server's rule (ADR-845) as far as a list tells it: the flash quest that ends first, else the first in order. */
function firstOf(quests: readonly Quest[]): Quest | null {
  const [first] = quests;
  if (first === undefined) return null;
  return quests.reduce((best, quest) => (endOf(quest) < endOf(best) ? quest : best), first);
}

/**
 * The next stop (ADR-845): the quest the server names, so Home, the trail and the seal name the same one; null when
 * nothing is open for this player now. Only a list from an older API, which names none, is searched here: the list does
 * not say which quest the organizer pinned.
 */
export function nextStop({ upNextId, categories }: QuestsView): Quest | null {
  if (upNextId === null) return null;
  const named = upNextId === undefined ? undefined : findQuest(categories, upNextId);
  return named ?? firstOf(categories.flatMap((stage) => stage.quests).filter(isFree));
}

/** Whether nothing is left to do in the whole event, as Home says it: every lantern burns, and nothing is next. */
export const isAllDone = (view: QuestsView): boolean =>
  nextStop(view) === null && view.categories.every(({ quests }) => quests.every(isLit));

/** Whether a quest of a stage played in order holds the ones after it no longer (`category_rule_lock` on the server). */
const passed = (quest: Quest): boolean =>
  quest.done > 0 || quest.state === "closed" || quest.flash !== null;

/** The quests that finishing `doneId` opens, because their stage is played in order. */
export const openedBy = (doneId: string, { quests }: Category): Quest[] =>
  quests.filter((quest, place) => {
    const before = quests.slice(0, place);
    return (
      quest.lock === "order_locked" &&
      before.some((earlier) => earlier.id === doneId) &&
      before.every((earlier) => earlier.id === doneId || passed(earlier))
    );
  });

/**
 * The next stop with `doneId` counted as finished, from the list the phone already holds: what a finished quest offers
 * while the new list is still on its way. One that is only with the event's team `opens` nothing behind it yet. Null when
 * that list cannot tell.
 */
export function nextStopAfter(view: QuestsView, doneId: string, opens = true): Quest | null {
  const next = nextStop(view);
  if (next !== null && next.id !== doneId) return next;
  const opened = new Set(opens ? view.categories.flatMap((stage) => openedBy(doneId, stage)) : []);
  // Where the server found nothing to do, a quest that looks open is one it knows to be no use to this player.
  const open = (quest: Quest) => next !== null && quest.id !== doneId && isFree(quest);
  return firstOf(
    view.categories
      .flatMap((stage) => stage.quests)
      .filter((quest) => opened.has(quest) || open(quest)),
  );
}
