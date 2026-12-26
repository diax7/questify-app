import { describe, expect, it } from "vitest";
import { readShop, type ShopReward } from "#src/event/shop-api.ts";
import { laneOf } from "#src/souk/lane-plan.ts";

const NOW = Date.parse("2030-01-01T10:00:00Z");
const ONCE = { perPlayerLimit: 1 };
/** One reservation of the first prize, which waits at the desk. */
const WAITS = { id: "p", rewardId: "r0", kind: "item", status: "reserved", source: "shop" };

/** The lane of a player with 300 points: which prizes its tickets, its goal and its shelves show. */
function lane(
  rewards: readonly Partial<ShopReward>[],
  {
    ended = false,
    torn = [],
    state = "open",
    desk = "open",
    ...more
  }: Readonly<
    { ended?: boolean; torn?: readonly string[]; state?: string; desk?: string } & Record<
      string,
      unknown
    >
  > = {},
) {
  const view = readShop({
    shop: { state, reservation: true, desk: { state: desk } },
    balance: 300,
    rewards: rewards.map((reward, at) => ({ id: `r${at}`, price: 100, stockLeft: 5, ...reward })),
    ...more,
  })!;
  const { tickets, goal, shelves, past } = laneOf(view, { now: NOW, ended, torn });
  return {
    tickets: tickets.map(({ rewardId }) => rewardId),
    goal: goal?.prize.reward.id ?? null,
    shelves: shelves.map(({ section, prizes }) => [section, prizes.map((one) => one.reward.id)]),
    past: past.map(({ rewardId }) => rewardId),
  };
}

const until = (hour: number) => `2030-01-01T${hour}:00:00Z`;
/** The ticket of the prize at this place of the shop. */
const ticket = (at: number, more: object) => ({
  ...WAITS,
  id: `t${at}`,
  rewardId: `r${at}`,
  ...more,
});

describe("the place of a prize on the lane", () => {
  it("is the goal's card alone while the player saves for it, and a shelf it leaves empty goes", () => {
    const shop = [{ price: 400, section: "featured" }, { section: "food" }, { section: "food" }];
    expect(lane(shop)).toMatchObject({ goal: "r0", shelves: [["food", ["r1", "r2"]]] });
    expect(lane(shop, { goalRewardId: "r1" })).toMatchObject({
      goal: "r1",
      shelves: [
        ["featured", ["r0"]],
        ["food", ["r2"]],
      ],
    });
  });

  it("is its shelf again after the event, when nobody saves any more, unless it can be had at once", () => {
    const over = { ended: true, goalRewardId: "r0" };
    const shelf = { goal: null, shelves: [[null, ["r0"]]] };
    expect(lane([{ price: 400 }], over)).toMatchObject(shelf);
    expect(lane([{}], { ...over, desk: "finished" })).toMatchObject(shelf);
    expect(lane([{}], over)).toMatchObject({ goal: "r0", shelves: [] });
  });

  it("is its ticket alone when the player cannot have another one", () => {
    const only = { tickets: ["r0"], goal: null, shelves: [[null, ["r1"]]] };
    const mine = { redemptions: [WAITS] };
    expect(lane([{ ...ONCE, heldByMe: 1 }, {}], mine)).toMatchObject(only);
    expect(lane([{ stockLeft: 0, heldByMe: 1 }, {}], mine)).toMatchObject(only);
  });

  it("is its shelf as well as its ticket when the player could have another one, but never the goal too", () => {
    const both = { tickets: ["r0"], goal: null, shelves: [[null, ["r0"]]] };
    const mine = { redemptions: [WAITS] };
    expect(lane([{ heldByMe: 1 }], mine)).toMatchObject(both);
    expect(lane([{ heldByMe: 1, price: 400 }], mine)).toMatchObject(both);
    expect(lane([{ heldByMe: 1 }], { ...mine, goalRewardId: "r0" })).toMatchObject(both);
  });

  it("stays its ticket while that is torn, and is the shelf and a used ticket after that", () => {
    const had = { redemptions: [{ ...WAITS, status: "handed_over" }] };
    const shop = [{ ...ONCE, heldByMe: 1 }];
    expect(lane(shop, { ...had, torn: ["p"] })).toEqual({
      tickets: ["r0"],
      goal: null,
      shelves: [],
      past: [],
    });
    expect(lane(shop, had)).toEqual({
      tickets: [],
      goal: null,
      shelves: [[null, ["r0"]]],
      past: ["r0"],
    });
  });

  it("keeps the order of the row when the desk takes one, so no ticket moves under the player's eyes", () => {
    // The server lists the one that was reserved last first; the row begins with the one that ends first.
    const [a, b, c] = [11, 12, 13].map((hour, at) => ticket(at, { reservedUntil: until(hour) }));
    const taken = [c, b].map((mine) => ({ ...mine, status: "handed_over" }));
    expect(lane([], { redemptions: [c, b, a] }).tickets).toEqual(["r0", "r1", "r2"]);
    const both = lane([], { redemptions: [...taken, a], torn: ["t2", "t1"] });
    expect(both.tickets).toEqual(["r0", "r1", "r2"]);
    // One that was used before the player came is none of them.
    const one = lane([], { redemptions: [...taken, a], torn: ["t1"] });
    expect(one).toMatchObject({ tickets: ["r0", "r1"], past: ["r2"] });
  });

  it("is only its ticket once the shop has closed", () => {
    expect(lane([{ price: 400 }, {}], { state: "closed", redemptions: [WAITS] })).toMatchObject({
      tickets: ["r0"],
      goal: null,
      shelves: [],
    });
  });
});

describe("the used tickets", () => {
  it("lie in the order in which they ended, the last first, and not in that of their reservations", () => {
    const redemptions = [null, until(11), until(13), until(12)].map((endedAt, at) =>
      ticket(at, { status: "handed_over", endedAt }),
    );
    expect(lane([], { redemptions }).past).toEqual(["r2", "r3", "r1", "r0"]);
  });
});
