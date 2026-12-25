import { describe, expect, it } from "vitest";
import type { GoalShop } from "@questify/shared";
import { pickGoal, type GoalReward } from "#src/home/goal";

const NOW = new Date("2026-11-01T12:00:00Z");
const OPEN: GoalShop = { state: "open", deskFinished: false, reservation: true };

const reward = (id: string, price: number, fields: Partial<GoalReward> = {}): GoalReward => ({
  id,
  kind: "item",
  name: { ar: `جائزة ${id}`, en: `Reward ${id}` },
  price,
  stockLeft: 5,
  perPlayerLimit: null,
  heldByMe: 0,
  opensAt: null,
  closesAt: null,
  communityLock: null,
  image: null,
  ...fields,
});

describe("pickGoal", () => {
  it("shows the pinned reward with what is left, never below zero", () => {
    const shop = [reward("cheap", 10), reward("hoodie", 500)];
    expect(pickGoal(shop, "hoodie", 380, NOW, OPEN)).toEqual({
      rewardId: "hoodie",
      name: { ar: "جائزة hoodie", en: "Reward hoodie" },
      price: 500,
      left: 120,
      pinned: true,
      soldOut: false,
      communityLock: null,
      shut: null,
      opensAt: null,
      image: null,
    });
    expect(pickGoal(shop, "hoodie", 600, NOW, OPEN)).toMatchObject({ left: 0, pinned: true });
    expect(pickGoal(shop, "hoodie", 500, NOW, OPEN)).toMatchObject({ left: 0 });
  });

  it("keeps a pinned reward that sold out, and says sold out", () => {
    const shop = [reward("a", 50, { stockLeft: 0 })];
    expect(pickGoal(shop, "a", 0, NOW, OPEN)).toMatchObject({
      rewardId: "a",
      soldOut: true,
      pinned: true,
    });
  });

  it("drops a pin at the player's limit for the next reachable reward", () => {
    const shop = [reward("a", 50, { perPlayerLimit: 1, heldByMe: 1 }), reward("b", 80)];
    expect(pickGoal(shop, "a", 0, NOW, OPEN)).toMatchObject({ rewardId: "b", pinned: false });
    const under = [reward("a", 50, { perPlayerLimit: 2, heldByMe: 1 }), reward("b", 80)];
    expect(pickGoal(under, "a", 0, NOW, OPEN)).toMatchObject({ rewardId: "a", pinned: true });
  });

  it("drops a pin that has closed for the next reachable reward", () => {
    const shop = [reward("a", 50, { closesAt: NOW }), reward("b", 80)];
    expect(pickGoal(shop, "a", 0, NOW, OPEN)).toMatchObject({ rewardId: "b", pinned: false });
    expect(pickGoal([reward("a", 50, { closesAt: NOW })], "a", 0, NOW, OPEN)).toBeNull();
    const later = [reward("a", 50, { closesAt: new Date("2026-11-01T12:00:01Z") })];
    expect(pickGoal(later, "a", 0, NOW, OPEN)).toMatchObject({ rewardId: "a", pinned: true });
  });

  it("falls back to the next reward when the pin is not in the shop", () => {
    expect(pickGoal([reward("a", 50)], "removed", 0, NOW, OPEN)).toMatchObject({
      rewardId: "a",
      pinned: false,
    });
  });

  it("picks the cheapest reward the player cannot yet afford", () => {
    const shop = [reward("big", 500), reward("affordable", 100), reward("coffee", 150)];
    expect(pickGoal(shop, null, 120, NOW, OPEN)).toEqual({
      rewardId: "coffee",
      name: { ar: "جائزة coffee", en: "Reward coffee" },
      price: 150,
      left: 30,
      pinned: false,
      soldOut: false,
      communityLock: null,
      shut: null,
      opensAt: null,
      image: null,
    });
  });

  it("carries the picture of the reward it shows", () => {
    const shop = [reward("a", 50, { image: "i1" }), reward("b", 80, { image: "i2" })];
    expect(pickGoal(shop, null, 10, NOW, OPEN)).toMatchObject({ rewardId: "a", image: "i1" });
    expect(pickGoal(shop, "b", 10, NOW, OPEN)).toMatchObject({ rewardId: "b", image: "i2" });
  });

  it("takes the first in shop order on a tie, and counts a price equal to the balance as affordable", () => {
    const shop = [reward("first", 200), reward("second", 200), reward("equal", 100)];
    expect(pickGoal(shop, null, 100, NOW, OPEN)?.rewardId).toBe("first");
  });

  it("skips rewards that are sold out, closed or already the player's (ADR-893)", () => {
    const shop = [
      reward("sold", 20, { stockLeft: 0 }),
      reward("closed", 30, { closesAt: NOW }),
      reward("limit", 40, { perPlayerLimit: 1, heldByMe: 1 }),
      reward("had", 50, { perPlayerLimit: 2, heldByMe: 1 }),
      reward("open", 60, { closesAt: new Date("2026-11-01T12:00:01Z"), perPlayerLimit: 2 }),
    ];
    expect(pickGoal(shop, null, 0, NOW, OPEN)?.rewardId).toBe("open");
    expect(pickGoal(shop, "limit", 0, NOW, OPEN)?.rewardId).toBe("open");
    expect(pickGoal(shop.slice(0, -1), null, 0, NOW, OPEN)).toBeNull();
  });

  it("counts a reward that opens later", () => {
    expect(pickGoal([reward("later", 50)], null, 0, NOW, OPEN)?.rewardId).toBe("later");
  });

  it("shows nothing when every reward is affordable or the shop is empty", () => {
    expect(pickGoal([reward("a", 10), reward("b", 20)], null, 20, NOW, OPEN)).toBeNull();
    expect(pickGoal([], null, 0, NOW, OPEN)).toBeNull();
    expect(pickGoal([], "gone", 0, NOW, OPEN)).toBeNull();
  });
});

describe("pickGoal and the shop's state (T-410, ADR-337)", () => {
  const shop = [reward("cheap", 10), reward("hoodie", 500)];

  it("shows no goal once the shop has closed, pinned or not", () => {
    expect(pickGoal(shop, "hoodie", 380, NOW, { ...OPEN, state: "closed" })).toBeNull();
    expect(pickGoal(shop, null, 0, NOW, { ...OPEN, state: "closed" })).toBeNull();
  });

  it("keeps the goal before the shop opens and while it is open", () => {
    expect(pickGoal(shop, "hoodie", 380, NOW, { ...OPEN, state: "not_open" })).toMatchObject({
      rewardId: "hoodie",
    });
    expect(pickGoal(shop, null, 20, NOW, OPEN)).toMatchObject({ rewardId: "hoodie" });
  });
});

/** What Home says of a prize the points are enough for: why it is shut, and when it opens. */
const shutOf = (fields: Partial<GoalReward> = {}, shop: Partial<GoalShop> = {}) => {
  const goal = pickGoal([reward("a", 50, fields)], "a", 50, NOW, { ...OPEN, ...shop });
  return goal === null ? "no goal" : [goal.shut, goal.opensAt];
};

describe("what keeps the goal from being reserved, whatever the points say", () => {
  const later = new Date("2026-11-01T12:00:01Z");

  it("is nothing while the shop would take the points", () => {
    expect(shutOf()).toEqual([null, null]);
    expect(shutOf({ opensAt: NOW })).toEqual([null, NOW.toISOString()]);
  });

  it("is that it opens later, with the time", () => {
    expect(shutOf({ opensAt: later })).toEqual(["not_yet", later.toISOString()]);
  });

  it("is the desk, for what is handed over there", () => {
    for (const kind of ["item", "experience"]) {
      expect(shutOf({ kind }, { reservation: false })).toEqual(["at_desk", null]);
      expect(shutOf({ kind }, { deskFinished: true })).toEqual(["desk_finished", null]);
      expect(shutOf({ kind }, { deskFinished: true, reservation: false })).toEqual([
        "desk_finished",
        null,
      ]);
    }
    const digital = { kind: "digital" };
    expect(shutOf(digital, { deskFinished: true, reservation: false })).toEqual([null, null]);
    expect(shutOf({ ...digital, opensAt: later })).toEqual(["not_yet", later.toISOString()]);
  });

  it("is the shop first, when it has not opened", () => {
    const closed = { state: "not_open", deskFinished: true, reservation: false } as const;
    expect(shutOf({ opensAt: later }, closed)).toEqual(["shop_closed", later.toISOString()]);
  });

  it("is said of the goal that is chosen by itself too", () => {
    const goal = pickGoal([reward("a", 50, { opensAt: later })], null, 0, NOW, OPEN);
    expect(goal).toMatchObject({ rewardId: "a", pinned: false, shut: "not_yet" });
  });
});

describe("pickGoal and a community lock (T-306c, CTO 8)", () => {
  const note = {
    goalId: "g",
    title: { ar: null, en: "Light the tower" },
    measure: "points" as const,
    threshold: 500,
    state: "waiting" as const,
    startsAt: NOW.toISOString(),
  };

  it("never picks a locked reward on its own, but keeps a pinned one with its note", () => {
    const shop = [reward("locked", 50, { communityLock: note }), reward("open", 80)];
    expect(pickGoal(shop, null, 10, NOW, OPEN)).toMatchObject({
      rewardId: "open",
      communityLock: null,
    });
    expect(pickGoal(shop, "locked", 10, NOW, OPEN)).toMatchObject({
      rewardId: "locked",
      pinned: true,
      communityLock: note,
    });
    expect(
      pickGoal([reward("locked", 50, { communityLock: note })], null, 10, NOW, OPEN),
    ).toBeNull();
  });
});
