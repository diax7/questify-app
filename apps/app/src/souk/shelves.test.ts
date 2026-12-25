import { describe, expect, it } from "vitest";
import { readShop, type ShopReward, type ShopView } from "#src/event/shop-api.ts";
import { acrossOf, boardsOf, hasFlag, prizeOf, shelvesOf, wayTo } from "#src/souk/shelves.ts";

const NOW = Date.parse("2030-01-01T10:00:00Z");
const LATER = "2030-01-01T12:00:00Z";

/** The shop as the server sends it, with 300 points to spend. */
const shop = (rewards: readonly Partial<ShopReward>[], more: object = {}): ShopView =>
  readShop({
    shop: { state: "open", reservation: true, desk: { state: "open" } },
    balance: 300,
    rewards: rewards.map((reward, at) => ({
      id: `r${at}`,
      name: { en: `Prize ${at}`, ar: null },
      kind: "item",
      price: 100,
      stockLeft: 5,
      ...reward,
    })),
    ...more,
  })!;
const one = (reward: Partial<ShopReward>, more: object = {}) => {
  const view = shop([reward], more);
  return prizeOf(view.rewards[0]!, view, NOW);
};
const atDesk = { shop: { state: "open", reservation: false, desk: { state: "open" } } };

describe("a prize on the shelf", () => {
  it("shines when it can be had now, and at no other time", () => {
    expect(one({ price: 300 })).toMatchObject({ glows: true, missing: 0, action: "redeem" });
    expect(one({ price: 301 })).toMatchObject({ glows: false, missing: 1, action: "too_dear" });
    expect(one({ opensAt: LATER }).glows).toBe(false);
    expect(one({ stockLeft: 0 })).toMatchObject({ glows: false, gone: true });
    expect(one({}, { shop: { state: "not_open", desk: { state: "open" } } }).glows).toBe(false);
  });

  it("shines when the desk sells it for what the player has", () => {
    expect(one({}, atDesk)).toMatchObject({ glows: true, action: "at_desk" });
    expect(one({ price: 900 }, atDesk)).toMatchObject({ glows: false, missing: 600 });
    expect(one({ stockLeft: 0 }, atDesk)).toMatchObject({ glows: false, gone: true });
  });

  it("knows the one that waits for this player", () => {
    const mine = { id: "p", rewardId: "r0", kind: "item", status: "reserved", source: "shop" };
    expect(one({ heldByMe: 1 }, { redemptions: [mine] }).mine).toBe(true);
    expect(one({ heldByMe: 1 }, { redemptions: [{ ...mine, status: "handed_over" }] }).mine).toBe(
      false,
    );
  });
});

describe("the button under a prize", () => {
  const mine = { id: "p", rewardId: "r0", kind: "item", status: "reserved", source: "shop" };

  it("leads to the ticket, to have the prize, or to save for it", () => {
    expect(wayTo(one({}), false)).toBe("reserve");
    expect(wayTo(one({ heldByMe: 1 }, { redemptions: [mine] }), false)).toBe("pass");
    expect(wayTo(one({ price: 900 }), false)).toBe("save");
    expect(wayTo(one({}, atDesk), false)).toBe("desk");
    expect(wayTo(one({ price: 900 }, atDesk), false)).toBe("save");
  });

  it("is not there when nothing helps", () => {
    for (const reward of [{ stockLeft: 0 }, { opensAt: LATER }, { perPlayerLimit: 1, heldByMe: 1 }])
      expect(wayTo(one(reward), false)).toBeNull();
    expect(wayTo(one({ stockLeft: 0 }, atDesk), false)).toBeNull();
    // After the event nothing more can be earned, but what the player has can still be spent.
    expect(wayTo(one({ price: 900 }), true)).toBeNull();
    expect(wayTo(one({ price: 900 }, atDesk), true)).toBeNull();
    expect(wayTo(one({}), true)).toBe("reserve");
    expect(wayTo(one({}, atDesk), true)).toBe("desk");
  });
});

const flag = (prize: ReturnType<typeof one>, more = {}) =>
  hasFlag(prize, { pinned: false, ended: false, ...more });

describe("the flag of a goal", () => {
  it("stands on what is worth saving for, unless the button under it says so already", () => {
    expect(flag(one({}))).toBe(true);
    expect(flag(one({ opensAt: LATER }))).toBe(true);
    expect(flag(one({ price: 900 }))).toBe(false);
    for (const reward of [{ stockLeft: 0 }, { perPlayerLimit: 1, heldByMe: 1 }])
      expect(flag(one(reward))).toBe(false);
    expect(flag(one({}), { ended: true })).toBe(false);
  });

  it("does not stand on what is on the player's ticket: as a goal it would show nowhere", () => {
    const mine = { id: "p", rewardId: "r0", kind: "item", status: "reserved", source: "shop" };
    expect(flag(one({ heldByMe: 1 }, { redemptions: [mine] }))).toBe(false);
  });

  it("always stands on the goal itself, which nothing else takes back", () => {
    for (const reward of [{ price: 900 }, { stockLeft: 0 }, { perPlayerLimit: 1, heldByMe: 1 }])
      expect(flag(one(reward), { pinned: true, ended: true })).toBe(true);
  });
});

const ids = (view: ShopView) =>
  shelvesOf(view, NOW).map(({ section, prizes }) => [section, prizes.map((p) => p.reward.id)]);

describe("the shelves", () => {
  it("stand in the shop's order, with what has no section on the last", () => {
    const view = shop([{ section: null }, { section: "food" }, { section: "featured" }]);
    expect(ids(view)).toEqual([
      ["featured", ["r2"]],
      ["food", ["r1"]],
      [null, ["r0"]],
    ]);
    expect(shelvesOf(shop([]), NOW)).toEqual([]);
  });

  it("start with what shines, then what is in reach, then what is shut, and end with what is gone", () => {
    const view = shop(
      [
        { stockLeft: 0 },
        { opensAt: LATER },
        { price: 900 },
        { price: 200 },
        { price: 100 },
        { stockLeft: 0, heldByMe: 1 },
      ],
      {
        redemptions: [{ id: "p", rewardId: "r5", status: "reserved", source: "shop" }],
      },
    );
    expect(ids(view)).toEqual([[null, ["r3", "r4", "r2", "r5", "r1", "r0"]]]);
  });
});

const names = (count: number, name = "Lantern") => Array.from({ length: count }, () => name);
const sizes = (count: number, across: number) =>
  boardsOf(names(count), across).map((board) => board.length);

describe("the boards of a shelf", () => {
  const phone = { room: 354, words: 1, look: "grid" } as const;

  it("hold pairs from four prizes on, and one each below that or when asked", () => {
    expect([1, 2, 3].map((count) => acrossOf({ ...phone, names: names(count) }))).toEqual([
      1, 1, 1,
    ]);
    expect(acrossOf({ ...phone, names: names(4) })).toBe(2);
    expect(acrossOf({ ...phone, names: names(9), look: "list" })).toBe(1);
  });

  it("hold one each where half a board has no room for a long name in two lines", () => {
    const long = names(4, "Two front-row seats for the lantern parade");
    expect(acrossOf({ ...phone, names: long })).toBe(2);
    expect(acrossOf({ ...phone, room: 284, names: long })).toBe(1);
    expect(acrossOf({ ...phone, words: 1.6, names: long })).toBe(1);
  });

  it("hold three on a large screen", () => {
    expect(acrossOf({ ...phone, room: 780, names: names(4) })).toBe(3);
  });

  it("leave no prize alone beside two empty places", () => {
    expect(sizes(5, 2)).toEqual([2, 2, 1]);
    expect(sizes(6, 3)).toEqual([3, 3]);
    expect(sizes(5, 3)).toEqual([3, 2]);
    expect(sizes(4, 3)).toEqual([2, 2]);
    expect(sizes(7, 3)).toEqual([3, 2, 2]);
    expect(sizes(2, 1)).toEqual([1, 1]);
    expect(boardsOf([1, 2, 3, 4, 5, 6, 7], 3).flat()).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
});
