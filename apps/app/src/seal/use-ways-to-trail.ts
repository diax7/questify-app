import { useEffect, useMemo } from "react";
import { closeQuestPages } from "#src/event/open-pages.ts";
import { leaveFor } from "#src/event/ways.ts";
import type { WaysOut } from "#src/seal/SealFoot.tsx";

/**
 * The ways on from a page over the trail, such as the scanner's or a game's. Each closes that page and the quest's own
 * page behind it, so "Back to the trail" leads to the trail. Once a quest is `finished` there its page goes at once: it
 * has nothing more to say, also to somebody who swipes back.
 */
export function useWaysToTrail(eventId: string, finished = false): WaysOut {
  useEffect(() => {
    if (finished) closeQuestPages();
  }, [finished]);
  return useMemo(() => {
    const leave = (...to: Parameters<typeof leaveFor>) => {
      closeQuestPages();
      leaveFor(...to);
    };
    return {
      next: (questId) => leave("quest", eventId, questId),
      way: (way) => leave(way, eventId),
      back: () => leave("quests", eventId),
    };
  }, [eventId]);
}
