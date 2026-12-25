import { isQuestType, type MessageKey } from "@questify/shared";
import { LOCK_TEXT } from "#src/event/outcome-text.ts";
import type { Category, Quest, QuestsView } from "#src/event/quests-api.ts";
import { unlockLine } from "#src/event/unlock.ts";
import type { Translate } from "#src/i18n/words.ts";

/** The line of each state that is not locked, open or about to open; a state this build does not know has none. */
const STATE_TEXT: Readonly<Record<string, MessageKey>> = {
  done: "questsTab.done",
  not_live: "questsTab.notLive",
  paused: "questsTab.paused",
  closed: "questsTab.closed",
};

/** The line under a quest that says why it cannot be played now, or nothing when it is open. */
export function stateLine(quest: Pick<Quest, "type" | "state" | "lock">): MessageKey | null {
  if (!isQuestType(quest.type)) {
    return "questsTab.unknown";
  }
  if (quest.state === "locked") {
    return quest.lock === null ? "questsTab.locked" : LOCK_TEXT[quest.lock];
  }
  if (quest.state === "not_yet" || quest.state === "open") {
    return null;
  }
  return STATE_TEXT[quest.state] ?? "questsTab.unknown";
}

/** The same in words, where a community lock names its goal's numbers instead (T-306c, ADR-228). */
export function stateText(
  quest: Quest,
  t: Translate,
  language: "ar" | "en",
  timeZone: string,
): string | null {
  const unlock =
    quest.state === "locked" && quest.communityLock !== null
      ? unlockLine(quest.communityLock, language, timeZone)
      : null;
  if (unlock !== null) {
    return t(unlock.key, unlock.values);
  }
  const key = stateLine(quest);
  return key === null ? null : t(key);
}

/** A quest and the stage it stands in, or null for one this list does not have. */
export function inStage(
  { categories }: Pick<QuestsView, "categories">,
  questId: string,
): Readonly<{ stage: Category; quest: Quest }> | null {
  for (const stage of categories) {
    const quest = stage.quests.find(({ id }) => id === questId);
    if (quest !== undefined) return { stage, quest };
  }
  return null;
}

/**
 * Whether a quest counts for its stage on the server: a flash quest and a live poll never do, because nobody can catch up
 * on them, nor one whose goal was missed.
 */
export const countsForStage = (
  quest: Pick<Quest, "flash" | "livePoll" | "communityLock">,
): boolean => quest.flash === null && !quest.livePoll && quest.communityLock?.state !== "missed";

/**
 * Whether a stage is finished by the server's rule (`category_done`), which pays its bonus and opens the stage after it:
 * every quest that counts was done once. One that may be done again does not hold the stage back.
 */
export function isStageDone({ quests }: Pick<Category, "quests">): boolean {
  const counted = quests.filter(countsForStage);
  return counted.length > 0 && counted.every((quest) => quest.done > 0);
}

/**
 * A game whose last try was used without a win. The server counts it as done all the same, so its stage goes on (ADR-213),
 * but there is nothing to celebrate about it.
 */
export const isSpent = ({ game, done }: Pick<Quest, "game" | "done">): boolean =>
  game !== null && !game.passed && done > 0;

/** Whether nothing is left to do in the whole event, as Home counts it. */
export const isAllDone = ({ categories }: Pick<QuestsView, "categories">): boolean =>
  categories.every(({ quests }) => quests.every(({ state }) => state === "done"));
