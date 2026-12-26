import { useIsFocused } from "expo-router";
import { api } from "#src/api/app-session.ts";
import { useQuestList } from "#src/event/quest-list.ts";
import { fetchQuests, findQuest } from "#src/event/quests-api.ts";
import { useEvery } from "#src/operator/use-every.ts";
import { sealKind } from "#src/seal/kind.ts";
import { useUnheard } from "#src/seal/unheard.ts";
import { useAward } from "#src/seal/use-award.ts";

/** Quick enough to feel like an answer to the scan, slow enough for a hall full of phones. */
export const ASK_EVERY_MS = 4000;

/**
 * Asks for one quest again and again while the page is looked at, and gives what it paid once somebody else has finished
 * it: no answer comes to this phone for that. What it earned is the difference in the list.
 */
export function useQuestWatch(eventId: string, questId: string) {
  const quest = findQuest(useQuestList(eventId)?.categories ?? [], questId);
  const type = sealKind(quest);
  const { taken, settling, picture, take } = useAward(eventId, type);
  const watching = taken === null && !settling;
  const focused = useIsFocused();
  useEvery(watching && focused ? ASK_EVERY_MS : null, () => fetchQuests(api.session, eventId));
  useUnheard(eventId, questId, watching, (before, answer) =>
    take({ questId, quest: before, answer }),
  );
  return { taken, picture, type };
}
