import { useCallback, useEffect, useRef } from "react";
import { stillOffers, wentBetween } from "#src/event/first-bonus.ts";
import { useLive } from "#src/event/LiveContext.tsx";
import type { Quest } from "#src/event/quests-api.ts";

/** Whoever saw a bonus go this short a time ago was after it: it was held out while the answer was being typed. */
export const A_MOMENT_MS = 60_000;

/**
 * Whether a quest held its bonus out to this player until now, or until a moment ago: `/live` may say that the last one
 * went while the player is still at the quest.
 */
export function useOffers(): (quest: Quest | undefined) => boolean {
  const { firstBonus } = useLive();
  const live = useRef(firstBonus);
  const went = useRef(new Map<string, number>());
  useEffect(() => {
    for (const id of wentBetween(live.current, firstBonus)) went.current.set(id, Date.now());
    live.current = firstBonus;
  }, [firstBonus]);
  return useCallback((quest) => {
    if (quest === undefined) return false;
    const at = went.current.get(quest.id);
    return stillOffers(quest, live.current) || (at !== undefined && Date.now() - at < A_MOMENT_MS);
  }, []);
}
