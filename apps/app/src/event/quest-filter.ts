import type { Quest } from "#src/event/quests-api.ts";
import { lookOf } from "#src/trail/stop-state.ts";

export const FILTERS = ["all", "open", "done"] as const;
export type Selection = (typeof FILTERS)[number];

/** The quests a player wants to read about. What a stage counts and pays goes on being said of all of its quests. */
export const filterQuests = (quests: readonly Quest[], choice: Selection): readonly Quest[] =>
  choice === "all" ? quests : quests.filter((quest) => lookOf(quest) === choice);
