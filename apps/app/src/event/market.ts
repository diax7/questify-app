import {
  rewardAction,
  type MyRedemption,
  type Settled,
  type ShopReward,
  type ShopView,
} from "#src/event/shop-api.ts";

function sameOffer(reward: ShopReward, item: Pick<ShopReward, "price" | "kind" | "name">) {
  return (
    item.price === reward.price &&
    item.kind === reward.kind &&
    item.name.ar === reward.name.ar &&
    item.name.en === reward.name.en
  );
}

/**
 * The player's own tickets of a prize, whatever became of them. An award with the same title or price is a different item.
 * Missing ids stay unlinked.
 */
export const reservedOf = (view: ShopView, prizeId: string): readonly MyRedemption[] =>
  view.redemptions.filter(({ source, rewardId }) => source === "shop" && rewardId === prizeId);

/** The ticket of this prize that waits at the desk, the most urgent one when there are several. */
export function reservationOf(reward: ShopReward, view: ShopView): MyRedemption | undefined {
  return reward.heldByMe === 0 ? undefined : groupPrizes(reservedOf(view, reward.id)).pickup[0];
}

/** What the shop leaves a player to spend: a closed one nothing, so its number stands on no page. */
export const spendableIn = ({ shop, balance }: ShopView): number | null =>
  shop.state === "closed" ? null : balance;

/** Whether a ticket still brings something: it waits at the desk, or holds a code. */
export const isLive = ({ status }: Pick<MyRedemption, "status">): boolean =>
  status === "reserved" || status === "delivered";

/** What counts against a reward's limit: everything the player has not given back or let run out. */
export const counts = ({ status }: MyRedemption): number =>
  status === "cancelled" || status === "expired" ? 0 : 1;

/** The shop with one redemption as the server has just confirmed it. The same answer twice changes nothing more. */
function withRedemption(view: ShopView, mine: MyRedemption, { balance, stockLeft }: Settled) {
  const before = view.redemptions.find((item) => item.id === mine.id);
  const held = counts(mine) - (before === undefined ? 0 : counts(before));
  return {
    ...view,
    balance,
    rewards: view.rewards.map((reward) =>
      reward.id === mine.rewardId
        ? {
            ...reward,
            stockLeft: stockLeft ?? reward.stockLeft,
            heldByMe: reward.heldByMe + held,
          }
        : reward,
    ),
    redemptions:
      before === undefined
        ? [mine, ...view.redemptions]
        : view.redemptions.map((item) => (item === before ? mine : item)),
  };
}

/**
 * The shop after a purchase, by the purchase's own answer. The list that says the same may be late or lost, and with the
 * old one the player would see points that are spent and buy the same prize again.
 */
export function withPurchase(
  view: ShopView,
  { id, name, image }: ShopReward,
  answer: Settled,
): ShopView {
  const bought = withRedemption(view, { ...answer.redemption, rewardId: id, name, image }, answer);
  return { ...bought, shop: { ...view.shop, firstRedemption: false } };
}

/** The shop after a reservation was given back, by that call's own answer. */
export function withReturned(view: ShopView, answer: Settled): ShopView {
  const { id, status } = answer.redemption;
  const mine = view.redemptions.find((item) => item.id === id);
  return mine === undefined
    ? { ...view, balance: answer.balance }
    : withRedemption(view, { ...mine, status }, answer);
}

/**
 * What has become of a prize since the player opened it. A refresh while the sheet is open must not silently change the
 * deal they look at: another price, name or kind is told before anything else.
 */
export function reviewOffer(view: ShopView, reviewed: ShopReward, now: number) {
  const reward = view.rewards.find((item) => item.id === reviewed.id);
  if (!reward || view.shop.state === "closed") return { stage: "removed" } as const;
  if (!sameOffer(reviewed, reward)) return { stage: "changed", reward } as const;
  return { stage: "same", reward, action: rewardAction(reward, view, now) } as const;
}

/** Whether it can be reserved now, as the player saw it. */
export function currentOffer(view: ShopView, reviewed: ShopReward, now: number): boolean {
  const offer = reviewOffer(view, reviewed, now);
  return offer.stage === "same" && offer.action === "redeem";
}

/**
 * Keep live codes discoverable and the most urgent pickup first. Never infer expiry from a local clock. One that is over but
 * `stays` keeps the place it had among those that wait.
 */
export function groupPrizes(
  items: readonly MyRedemption[],
  stays: (item: MyRedemption) => boolean = () => false,
) {
  const waits = (item: MyRedemption) =>
    item.status === "reserved" || (!isLive(item) && stays(item));
  const pickup = items.filter(waits).sort((a, b) => deadline(a) - deadline(b));
  const codes = items.filter((item) => item.status === "delivered");
  const history = items.filter((item) => !isLive(item) && !waits(item));
  return { pickup, codes, history };
}

function deadline(item: MyRedemption) {
  if (!item.reservedUntil) return Infinity;
  const time = Date.parse(item.reservedUntil);
  return Number.isFinite(time) ? time : Infinity;
}
