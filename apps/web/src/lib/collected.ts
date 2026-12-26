import type { Economy } from "@questify/shared";
import type { Results } from "#src/lib/prizes.ts";
import { prizesOut } from "#src/lib/result-steps.ts";
import { takenOf } from "#src/lib/reward-shelf.ts";
import { countedOf, type Counted } from "#src/lib/told.ts";

/** Everything the prize desk hands over: what was bought in the shop, won by a rank or given for a quest. */
export type HandedOver = Readonly<{
  economy: Pick<Economy, "rewards">;
  results: Pick<Results, "places">;
  /** Things given for quests that are in somebody's hands (`questItemsCollectedOf`). */
  items: number;
}>;

const sumOf = (counts: readonly number[]): number => counts.reduce((sum, count) => sum + count, 0);

const rewardsCollected = ({ rewards }: HandedOver["economy"]) =>
  rewards.map((sold) => ({ id: sold.id, count: takenOf(sold).collected }));

/** How many prizes are in somebody's hands: the same three kinds whose people the desk still waits for. */
export const collectedInAll = (handed: HandedOver): number =>
  sumOf(rewardsCollected(handed.economy).map(({ count }) => count)) +
  prizesOut(handed.results.places).given +
  handed.items;

/** How many of each reward of the shop are, as the paper tells it beside the number of all prizes. */
export const collectedOf = (handed: HandedOver): Counted =>
  countedOf(rewardsCollected(handed.economy), collectedInAll(handed));
