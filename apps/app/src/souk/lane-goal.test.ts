import { describe, expect, it } from "vitest";
import { readShop, type ShopReward } from "#src/event/shop-api.ts";
import { goalOf } from "#src/souk/lane-goal.ts";

const NOW = Date.parse("2030-01-01T10:00:00Z");
const EARLIER = "2030-01-01T09:00:00Z";
const LOCK = {
  goalId: "g",
  title: { ar: null, en: "All together" },
  measure: "points",
  threshold: 10,
  state: "waiting",
  startsAt: EARLIER,
};

/** What the lane names as the goal of a player with 300 points. */
const goal = (
  rewards: readonly (Partial<Omit<ShopReward, "communityLock">> & { communityLock?: unknown })[],
  { state = "open", pinned = null }: { state?: string; pinned?: string | null } = {},
) =>
  goalOf(
    readShop({
      shop: { state },
      balance: 300,
      goalRewardId: pinned,
      rewards: rewards.map((reward, at) => ({ id: `r${at}`, price: 400, stockLeft: 5, ...reward })),
    })!,
    NOW,
  );

describe("the prize a player saves for", () => {
  it("is the cheapest they do not have enough for yet, the first of two that cost the same", () => {
    expect(goal([{ price: 900 }, { price: 500 }, { price: 500 }, { price: 200 }])).toMatchObject({
      rewardId: "r1",
      left: 200,
      pinned: false,
    });
    expect(goal([{ price: 300 }])).toBeNull();
  });

  it("is the one they pinned, whatever it costs and also when none are left", () => {
    expect(goal([{ price: 100, stockLeft: 0 }, {}], { pinned: "r0" })).toMatchObject({
      rewardId: "r0",
      left: 0,
      pinned: true,
      soldOut: true,
    });
  });

  it("is never one that has ended or that they have as often as they may", () => {
    const over = { closesAt: EARLIER };
    const had = { perPlayerLimit: 1, heldByMe: 1 };
    expect(goal([over, had])).toBeNull();
    expect(goal([over, { price: 700 }], { pinned: "r0" })).toMatchObject({ rewardId: "r1" });
    expect(goal([had, { price: 700 }], { pinned: "r0" })).toMatchObject({ rewardId: "r1" });
  });

  it("is never by itself one that is gone or that a community goal holds back", () => {
    expect(goal([{ stockLeft: 0 }, { communityLock: LOCK }])).toBeNull();
    expect(goal([{ communityLock: LOCK }], { pinned: "r0" })?.communityLock).not.toBeNull();
  });

  it("is by itself never one they already have, but stays the one they pinned while they may get another", () => {
    const had = { perPlayerLimit: 2, heldByMe: 1 };
    expect(goal([had, { heldByMe: 1 }])).toBeNull();
    expect(goal([had, { price: 700 }])).toMatchObject({ rewardId: "r1", pinned: false });
    expect(goal([had, { price: 700 }], { pinned: "r0" })).toMatchObject({
      rewardId: "r0",
      pinned: true,
    });
  });

  it("is nothing once the shop has closed", () => {
    expect(goal([{}], { state: "closed", pinned: "r0" })).toBeNull();
  });
});
