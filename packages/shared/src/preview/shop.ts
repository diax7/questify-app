import { sampleTime, textOf, textOrNull, type Sample } from "#src/preview/sample";
import type { PreviewEvent, PreviewReward, PreviewShop } from "#src/preview/team";
import { goalShutOf, type GoalShut } from "#src/rewards/goal";
import type { ShopState } from "#src/rewards/shop-window";

/** The rewards shop as the sample player reads it (`GET /v1/events/{id}/shop`), and what Home says about it. */

const DAY = 86_400_000;

/** When the shop closes: the event's end and the days its team gave it after that. */
const closesAt = (event: PreviewEvent, shop: PreviewShop, sample: Sample): string =>
  new Date(Date.parse(sample.at(event.endsAt)) + shop.daysAfter * DAY).toISOString();

function shopState(shop: PreviewShop, sample: Sample): ShopState {
  if (sample.statusNow === "scheduled") return "not_open";
  return sample.statusNow === "ended" && shop.daysAfter === 0 ? "closed" : "open";
}

type Hours = readonly Readonly<{ opensAt: string; closesAt: string }>[];

const deskHours = (shop: PreviewShop, sample: Sample): Hours | null =>
  shop.desk.hours?.map((window) => ({
    opensAt: sample.at(window.opensAt),
    closesAt: sample.at(window.closesAt),
  })) ?? null;

/** Whether the prize desk hands anything over now, and whether it ever will again (FR-1716). */
function deskState(hours: Hours | null, now: number): "open" | "closed" | "finished" {
  if (hours === null) return "open";
  if (hours.every((window) => Date.parse(window.closesAt) <= now)) return "finished";
  const open = hours.some(
    (window) => Date.parse(window.opensAt) <= now && now < Date.parse(window.closesAt),
  );
  return open ? "open" : "closed";
}

/** The end of the desk's last hours, when that comes before the shop's own close (ADR-338). */
function deskEnd(hours: Hours | null, close: string): string | null {
  const ends = (hours ?? []).map((window) => window.closesAt).sort();
  const last = ends.at(-1);
  return last !== undefined && last < close ? last : null;
}

/** `shopWindow` on Home. */
export function shopWindowOf(event: PreviewEvent, shop: PreviewShop, sample: Sample) {
  const close = closesAt(event, shop, sample);
  return {
    state: shopState(shop, sample),
    closesAt: close,
    deskEndsAt: deskEnd(deskHours(shop, sample), close),
  };
}

const stillOpen = (reward: PreviewReward, sample: Sample): boolean =>
  reward.closesAt === null || Date.parse(sample.at(reward.closesAt)) > sample.now;

/** The rewards a player can still take, in the shop's order; none once it has closed. */
export const onOffer = (
  rewards: readonly PreviewReward[],
  shop: PreviewShop,
  sample: Sample,
): readonly PreviewReward[] =>
  shopState(shop, sample) === "closed"
    ? []
    : rewards.filter((reward) => reward.stockLeft > 0 && stillOpen(reward, sample));

/** What keeps the player from reserving a reward now, by the server's own rule. */
function shutOf(reward: PreviewReward, shop: PreviewShop, sample: Sample): GoalShut | null {
  const opensAt = sampleTime(sample, reward.opensAt);
  return goalShutOf(
    { kind: reward.kind, opensAt: opensAt === null ? null : new Date(opensAt) },
    {
      state: shopState(shop, sample),
      deskFinished: deskState(deskHours(shop, sample), sample.now) === "finished",
      reservation: shop.reservation,
    },
    new Date(sample.now),
  );
}

/** Home's next goal (FR-803): the cheapest reward the player cannot afford yet, or none once the shop has closed. */
export function goalOf(
  rewards: readonly PreviewReward[],
  shop: PreviewShop,
  sample: Sample,
  balance: number,
) {
  const [next] = onOffer(rewards, shop, sample)
    .filter((reward) => reward.price > balance)
    .sort((a, b) => a.price - b.price);
  return next === undefined
    ? null
    : {
        rewardId: next.id,
        name: textOf(next.name),
        price: next.price,
        left: next.price - balance,
        pinned: false,
        soldOut: false,
        communityLock: null,
        shut: shutOf(next, shop, sample),
        opensAt: sampleTime(sample, next.opensAt),
        image: next.image ?? null,
      };
}

const rewardView = (reward: PreviewReward, sample: Sample) => ({
  id: reward.id,
  kind: reward.kind,
  name: textOf(reward.name),
  description: textOf(reward.description),
  price: reward.price,
  stockLeft: reward.stockLeft,
  perPlayerLimit: reward.perPlayerLimit,
  heldByMe: 0,
  opensAt: sampleTime(sample, reward.opensAt),
  closesAt: sampleTime(sample, reward.closesAt),
  section: reward.section,
  tags: { new: reward.tags.new, limited: reward.tags.limited, popular: false },
  communityLock: null,
  image: reward.image ?? null,
});

export function shopBody(
  event: PreviewEvent,
  shop: PreviewShop,
  rewards: readonly PreviewReward[],
  { sample, balance }: Readonly<{ sample: Sample; balance: number }>,
) {
  const hours = deskHours(shop, sample);
  const { pin } = shop.desk;
  return {
    shop: {
      state: shopState(shop, sample),
      closesAt: closesAt(event, shop, sample),
      pickupMinutes: shop.pickupMinutes,
      rules: textOrNull(shop.rules),
      firstRedemption: true,
      spendLowersRank: shop.spendLowersRank,
      reservation: shop.reservation,
      desk: {
        location: textOrNull(shop.desk.location),
        pin: pin === null ? null : { lat: pin.lat, lng: pin.lng },
        hours,
        state: deskState(hours, sample.now),
        confirm: shop.handoverConfirm,
        timeZone: event.timezone,
      },
    },
    balance,
    goalRewardId: null,
    rewards: rewards.map((reward) => rewardView(reward, sample)),
    redemptions: [],
  };
}
