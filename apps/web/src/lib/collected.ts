import type { Economy } from "@questify/shared";
import { queuesOf } from "#src/lib/prize-queues.ts";
import type { Results } from "#src/lib/prizes.ts";
import type { QuestItem } from "#src/lib/quest-items.ts";
import { prizesOut } from "#src/lib/result-steps.ts";
import { takenOf } from "#src/lib/reward-shelf.ts";
import { countedOf, type Counted } from "#src/lib/told.ts";

/** Everything the prize desk hands over: what was bought in the shop, won by a rank or given for a quest. */
export type HandedOver = Readonly<{
  economy: Pick<Economy, "rewards" | "unclaimed">;
  results: Pick<Results, "places">;
  items: readonly Pick<QuestItem, "unitsOut">[];
}>;

const sumOf = (counts: readonly number[]): number => counts.reduce((sum, count) => sum + count, 0);

/** The items of quests that are in somebody's hands: what is out of the stock, less what still waits at the desk. */
function itemsCollected({ economy, results, items }: HandedOver): number {
  const waiting = queuesOf(economy, results).find(({ key }) => key === "items")?.count ?? 0;
  return Math.max(0, sumOf(items.map(({ unitsOut }) => unitsOut)) - waiting);
}

const rewardsCollected = ({ rewards }: HandedOver["economy"]) =>
  rewards.map((sold) => ({ id: sold.id, count: takenOf(sold).collected }));

/** How many prizes are in somebody's hands: the same three kinds whose people the desk still waits for. */
export const collectedInAll = (handed: HandedOver): number =>
  sumOf(rewardsCollected(handed.economy).map(({ count }) => count)) +
  prizesOut(handed.results.places).given +
  itemsCollected(handed);

/** How many of each reward of the shop are, as the paper tells it beside the number of all prizes. */
export const collectedOf = (handed: HandedOver): Counted =>
  countedOf(rewardsCollected(handed.economy), collectedInAll(handed));
