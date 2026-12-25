import { goalShutOf, type GoalShop, type GoalShut } from "@questify/shared";
import type { CommunityLock } from "#src/community/lock-note";

type Text = Readonly<{ ar: string | null; en: string | null }>;

/** A reward of the shop as the goal reads it (`shop_rewards`, in shop order). */
export type GoalReward = Readonly<{
  id: string;
  kind: string;
  name: Text;
  price: number;
  stockLeft: number;
  perPlayerLimit: number | null;
  heldByMe: number;
  opensAt: Date | null;
  closesAt: Date | null;
  /** The community goal locking it (T-306c), or null. */
  communityLock: CommunityLock | null;
  /** The picture's image id, or null. */
  image: string | null;
}>;

/** Home's goal (FR-803): the pinned reward, or the next one the player can reach and does not have yet (FR-1616). */
export type Goal = Readonly<{
  rewardId: string;
  name: Text;
  price: number;
  /** Points still to earn; 0 means the player can redeem it now. */
  left: number;
  pinned: boolean;
  soldOut: boolean;
  /** A pinned reward a community goal still locks (CTO 8): the card shows this note instead of the points to go. */
  communityLock: CommunityLock | null;
  /** What else keeps the player from reserving it now, whatever their points say; null for nothing. */
  shut: GoalShut | null;
  /** When it opens in the shop; null when it has no such time. */
  opensAt: string | null;
  image: string | null;
}>;

/** Still open to this player: not past its closing time and not at their limit (stock aside). */
const stillOpen = (reward: GoalReward, now: Date): boolean =>
  (reward.closesAt === null || reward.closesAt > now) &&
  (reward.perPlayerLimit === null || reward.heldByMe < reward.perPlayerLimit);

/** Still ahead of this player: not theirs yet (ADR-893), in stock, still open and not locked by a community goal (T-306c). */
const reachable = (reward: GoalReward, now: Date): boolean =>
  reward.heldByMe === 0 &&
  reward.stockLeft > 0 &&
  stillOpen(reward, now) &&
  reward.communityLock === null;

/**
 * The goal (FR-803, FR-1616, ADR-161): none once the shop has closed (ADR-337: the balance can no longer be redeemed);
 * else the pinned reward while it is in the shop, not closed and under the player's limit, whatever its stock (a
 * sold-out pin says so) or community lock (it carries the lock's note); otherwise the cheapest reachable reward the
 * player cannot yet afford, never a community-locked one or one they already have (ADR-893), the first in shop order on
 * a tie; otherwise none. The app's shop chooses the same way (`apps/app/src/souk/lane-goal.ts`).
 */
export function pickGoal(
  rewards: readonly GoalReward[],
  pinnedId: string | null,
  balance: number,
  now: Date,
  shop: GoalShop,
): Goal | null {
  if (shop.state === "closed") {
    return null;
  }
  const goalOf = (reward: GoalReward, isPinned: boolean): Goal => ({
    rewardId: reward.id,
    name: reward.name,
    price: reward.price,
    left: Math.max(reward.price - balance, 0),
    pinned: isPinned,
    soldOut: reward.stockLeft <= 0,
    communityLock: reward.communityLock,
    shut: goalShutOf(reward, shop, now),
    opensAt: reward.opensAt?.toISOString() ?? null,
    image: reward.image,
  });
  const pinned = rewards.find((reward) => reward.id === pinnedId && stillOpen(reward, now));
  if (pinned !== undefined) {
    return goalOf(pinned, true);
  }
  const next = rewards
    .filter((reward) => reward.price > balance && reachable(reward, now))
    .reduce<GoalReward | undefined>(
      (best, reward) => (best === undefined || reward.price < best.price ? reward : best),
      undefined,
    );
  return next === undefined ? null : goalOf(next, false);
}
