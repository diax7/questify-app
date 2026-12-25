import type { ActivityEntry } from "#src/event/activity-api.ts";
import { findQuest, type Category } from "#src/event/quests-api.ts";
import type { Bilingual } from "#src/i18n/text.ts";

/** The quest an evening ended with: what kind it was, and what it was called. */
export type LastQuest = Readonly<{ type: string; title: Bilingual }>;

type Line = Pick<ActivityEntry, "kind" | "questId" | "title">;
const NO_NAME: Bilingual = { ar: null, en: null };

/** The newest line about a quest that still counts. The newest stands first, so what took a quest back stands before it. */
function newest(entries: readonly Line[]): Line | undefined {
  const takenBack = new Set<string>();
  return entries.find(({ kind, questId }) => {
    if (questId === undefined) return false;
    if (kind === "removal") takenBack.add(questId);
    return kind === "quest" && !takenBack.delete(questId);
  });
}

/** The last quest of a player's record; null for a record without one. */
export function lastQuest(
  entries: readonly Line[],
  categories: readonly Category[],
): LastQuest | null {
  const line = newest(entries);
  if (line?.questId === undefined) return null;
  const quest = findQuest(categories, line.questId);
  return { type: quest?.type ?? "", title: line.title ?? quest?.title ?? NO_NAME };
}
