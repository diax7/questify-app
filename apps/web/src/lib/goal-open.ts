import type { Goal } from "#src/lib/community.ts";

/**
 * What the page of community goals has open over it, by its address: a new goal (`?new=1`, with `like` the goal it is
 * copied from) or one that is there (`?edit={id}`).
 */
export const GOAL_ADDRESS = ["new", "like", "edit"] as const;
export type GoalAddress = (typeof GOAL_ADDRESS)[number];

/** What a form starts from: a goal that is there, a copy of one, or nothing yet. */
export type GoalStart = Readonly<{
  /** Null for a new one. */
  goal: Goal | null;
  /** The goal a new one is copied from. */
  like: Goal | null;
}>;

type Read = (name: GoalAddress) => string | null;

/** The one goal the address is about; null when it names none. */
export const namedGoal = (read: Read): string | null => read("edit") ?? read("like");

/** Whether the address asks for anything at all to be open. */
export const asksForGoal = (read: Read): boolean =>
  GOAL_ADDRESS.some((name) => read(name) !== null);

/** What the address opens, with `named` the goal it is about while that is there; null when there is nothing to open. */
export function goalToOpen(read: Read, named: Goal | null): GoalStart | null {
  if (read("new") !== null) {
    const copies = read("like") !== null;
    return copies && named === null ? null : { goal: null, like: copies ? named : null };
  }
  return read("edit") === null || named === null ? null : { goal: named, like: null };
}
