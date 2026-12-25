import type { Goal } from "#src/event/home-api.ts";
import { groupPrizes } from "#src/event/market.ts";
import type { MyRedemption, ShopReward, ShopView } from "#src/event/shop-api.ts";
import { goalOf, openTo } from "#src/souk/lane-goal.ts";
import { prizeOf, shelvesOf, type Prize, type Shelf } from "#src/souk/shelves.ts";

/** Where everything of the shop stands on the lane. */
export type LanePlan = Readonly<{
  /** At its head: the tickets that wait at the desk, those torn while the player looked on in their places, and the codes. */
  tickets: readonly MyRedemption[];
  /** Under them the prize the player saves for; null when no card shows one. */
  goal: Readonly<{ goal: Goal; prize: Prize }> | null;
  shelves: readonly Shelf[];
  /** At its end the used tickets, the one that ended last first. */
  past: readonly MyRedemption[];
}>;

/** An older API sends no date: such a ticket lies under those that have one. */
const endOf = ({ endedAt }: MyRedemption): number => (endedAt === null ? 0 : Date.parse(endedAt));

/**
 * Every prize has one place on the lane. What a ticket shows is not the goal as well, and what stands at the head is not on a
 * shelf under it once more, unless the player could have another one of what is on their ticket.
 */
export function laneOf(
  view: ShopView,
  { now, ended, torn }: Readonly<{ now: number; ended: boolean; torn: readonly string[] }>,
): LanePlan {
  const { pickup, codes, history } = groupPrizes(view.redemptions, ({ id }) => torn.includes(id));
  const tickets = [...pickup, ...codes];
  const onTicket = ({ id }: ShopReward) => tickets.some(({ rewardId }) => rewardId === id);
  const goal = goalOf(view, now);
  const wanted = view.rewards.find((reward) => reward.id === goal?.rewardId && !onTicket(reward));
  const prize = wanted && prizeOf(wanted, view, now);
  // After the event nobody can save any more: then only what can be had at once is still a goal.
  const stands = goal !== null && prize && (prize.glows || !ended) ? { goal, prize } : null;
  const another = (reward: ShopReward) => reward.stockLeft > 0 && openTo(reward, now);
  const rest = view.rewards.filter(
    (reward) => reward !== stands?.prize.reward && (!onTicket(reward) || another(reward)),
  );
  return {
    tickets,
    goal: stands,
    shelves: view.shop.state === "closed" ? [] : shelvesOf({ ...view, rewards: rest }, now),
    // The server lists them by when they were reserved.
    past: history.sort((a, b) => endOf(b) - endOf(a)),
  };
}
