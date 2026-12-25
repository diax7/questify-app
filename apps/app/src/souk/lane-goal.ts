import type { Goal } from "#src/event/home-api.ts";
import type { ShopReward, ShopView } from "#src/event/shop-api.ts";

/** Whether this player can still get one, or one more: it has not ended, and they have fewer of it than one person may. */
export const openTo = ({ closesAt, perPlayerLimit, heldByMe }: ShopReward, now: number): boolean =>
  (closesAt === null || Date.parse(closesAt) > now) &&
  (perPlayerLimit === null || heldByMe < perPlayerLimit);

/** The cheapest of them, the first in the shop's order when two cost the same. */
const cheapest = (rewards: readonly ShopReward[]): ShopReward | undefined =>
  [...rewards].sort((a, b) => a.price - b.price)[0];

/**
 * The prize the player saves for, chosen as the API chooses it for Home (`apps/api/src/home/goal.ts`), so both pages name
 * the same one: the one they pinned, or else the next they do not have enough for yet and do not have either (ADR-893).
 */
export function goalOf(
  { shop, balance, goalRewardId, rewards }: ShopView,
  now: number,
): Goal | null {
  if (shop.state === "closed") return null;
  const possible = rewards.filter((reward) => openTo(reward, now));
  const pinned = possible.find(({ id }) => id === goalRewardId);
  const reward =
    pinned ??
    cheapest(
      possible.filter(
        ({ price, stockLeft, heldByMe, communityLock }) =>
          price > balance && stockLeft > 0 && heldByMe === 0 && communityLock === null,
      ),
    );
  if (reward === undefined) return null;
  return {
    rewardId: reward.id,
    name: reward.name,
    image: reward.image,
    price: reward.price,
    left: Math.max(0, reward.price - balance),
    pinned: pinned !== undefined,
    soldOut: reward.stockLeft <= 0,
    communityLock: reward.communityLock,
  };
}
