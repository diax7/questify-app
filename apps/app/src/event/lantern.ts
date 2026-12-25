import type { Quest } from "#src/event/quests-api.ts";

/**
 * Whether a quest's lantern burns: from its first time on, also while it can be done again (ADR-881). Home, the trail and
 * the event's story count the same ones; what is left to do in it the quest says itself.
 */
export const isLit = ({ done }: Pick<Quest, "done">): boolean => done > 0;
