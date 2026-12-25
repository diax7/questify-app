import type { Goal } from "#src/event/home-api.ts";

/** Where the reward a player saves for stands: none left, held back by a community goal, payable now, or still ahead. */
export type GoalState = "gone" | "locked" | "ready" | "ahead";

export function goalState(goal: Goal): GoalState {
  if (goal.soldOut) return "gone";
  if (goal.communityLock !== null) return "locked";
  return goal.left <= 0 ? "ready" : "ahead";
}

/** After the event nothing more can be earned, so a reward that is still ahead is not one to save for any more. */
export const goalStands = (goal: Goal, ended: boolean): boolean =>
  !ended || goalState(goal) === "ready";
