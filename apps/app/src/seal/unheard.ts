import { useCallback, useEffect, useRef } from "react";
import type { Paid } from "#src/event/award.ts";
import { isAllDone } from "#src/event/next-stop.ts";
import { questsOf, useQuestList } from "#src/event/quest-list.ts";
import {
  paidExtrasOf,
  type Bonus,
  type Category,
  type Quest,
  type QuestsView,
} from "#src/event/quests-api.ts";
import { countsForStage, inStage, isSpent, isStageDone } from "#src/event/quest-state.ts";

/** What the phone knew of a quest, and what was paid for it since. */
type News = Readonly<{ quest: Quest; answer: Paid }>;

/** What a stage has paid for being finished between the two. */
function bonusBetween(then: Category, now: Category): Bonus | null {
  const points = now.bonus.earned - then.bonus.earned;
  return points > 0 ? { points, category: now.name, item: null } : null;
}

type Seen = NonNullable<ReturnType<typeof inStage>>;

/** Whether the quest was the last one of its stage. */
const finishedStage = (then: Seen, now: Seen): boolean =>
  countsForStage(now.quest) && isStageDone(now.stage) && !isStageDone(then.stage);

/**
 * What was paid for a quest though no answer on this phone said so: its answer was lost on the way back, the event's team
 * scanned the player's code, or approved a photo while its page stood open. It is what the new list says more than the
 * one from before. Null when nothing was finished in between, and for a game whose tries are only used up, unless that
 * finished its stage or the event.
 */
export function unheard(questId: string, before: QuestsView, after: QuestsView): News | null {
  const then = inStage(before, questId);
  const now = inStage(after, questId);
  if (then === null || now === null || now.quest.done <= then.quest.done) return null;
  const answer: Paid = {
    ...paidExtrasOf({}),
    points: Math.max(0, now.quest.earned - then.quest.earned),
    bonus: bonusBetween(then.stage, now.stage),
  };
  if (!isSpent(now.quest)) return { quest: then.quest, answer };
  const finished = finishedStage(then, now) || (isAllDone(after) && !isAllDone(before));
  return finished ? { quest: then.quest, answer: { ...answer, spent: true } } : null;
}

/**
 * Watches the list of an event for a payment of one quest that nobody here heard of, so its seal falls as well. While
 * something else is at it (`listens` is false: a request runs, a seal stands, a game waits to be counted) it waits, and
 * then compares with what it knew before. Whoever takes an answer calls what this gives right after it: that answer is
 * in the list by then, and what the list says of it is no news any more.
 */
export function useUnheard(
  eventId: string,
  questId: string | undefined,
  listens: boolean,
  tell: (quest: Quest, answer: Paid) => void,
): () => void {
  const view = useQuestList(eventId);
  const known = useRef(view);
  const told = useRef(tell);
  told.current = tell;
  useEffect(() => {
    if (!listens) return;
    const before = known.current;
    known.current = view;
    if (questId === undefined || before === null || view === null) return;
    const news = unheard(questId, before, view);
    if (news !== null) told.current(news.quest, news.answer);
  }, [view, questId, listens]);
  return useCallback(() => {
    known.current = questsOf(eventId);
  }, [eventId]);
}
