import type { Economy } from "@questify/shared";
import type { Results } from "#src/lib/prizes.ts";
import { prizesOut } from "#src/lib/result-steps.ts";

/** Where a prize can wait to be collected: ordered in the shop, won by a rank, or given for a quest. */
export type QueueKey = "shop" | "ranks" | "items";

export type Queue = Readonly<{ key: QueueKey; count: number }>;

/** Everything that waits for the people it belongs to, by where it came from; nothing where nobody waits. */
export function queuesOf(
  { unclaimed, rewards }: Pick<Economy, "unclaimed" | "rewards">,
  { places }: Pick<Results, "places">,
): readonly Queue[] {
  const shop = rewards.reduce((sum, reward) => sum + reward.unclaimed, 0);
  const ranks = prizesOut(places).waiting;
  const all: readonly Queue[] = [
    { key: "shop", count: shop },
    { key: "ranks", count: ranks },
    // The total counts the items of quests too, and no list tells them apart.
    { key: "items", count: unclaimed - shop - ranks },
  ];
  return all.filter(({ count }) => count > 0);
}
