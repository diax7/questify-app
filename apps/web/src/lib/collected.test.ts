import { describe, expect, it } from "vitest";
import { collectedInAll, collectedOf, type HandedOver } from "#src/lib/collected.ts";
import type { Place } from "#src/lib/prizes.ts";

/** Rewards of the shop: how many were taken, and how many of those still wait at the desk. */
type Sold = readonly [redeemed: number, unclaimed: number];

/** What the desk handed over, or still holds: rewards, prizes of the first ranks, and items of quests. */
function handed(
  sold: readonly Sold[],
  ranks: readonly string[] = [],
  items: Readonly<{ out: readonly number[]; waiting: number }> = { out: [], waiting: 0 },
): HandedOver {
  const waiting = sold.reduce((sum, [, unclaimed]) => sum + unclaimed, 0);
  return {
    economy: {
      unclaimed: waiting + ranks.filter((status) => status === "reserved").length + items.waiting,
      rewards: sold.map(([redeemed, unclaimed], at) => ({
        id: `r${at}`,
        name: { ar: null, en: "Scarf" },
        price: 10,
        redeemed,
        unclaimed,
        stockLeft: 1,
        removed: false,
      })),
    },
    results: {
      places: ranks.map(
        (prizeStatus) => ({ prize: { id: "cup" }, prizeStatus }) as unknown as Place,
      ),
    },
    items: items.out.map((unitsOut) => ({ unitsOut })),
  };
}

const given = (count: number) => Array.from({ length: count }, () => "handed_over");
const told = (all: HandedOver) => [...collectedOf(all).values()].map((one) => one.told);

describe("the prizes in somebody's hands", () => {
  it("are what was handed over, not what is only reserved", () => {
    expect(
      collectedInAll(
        handed([
          [30, 25],
          [20, 1],
          [6, 6],
        ]),
      ),
    ).toBe(24);
  });

  it("are of every kind the desk hands over", () => {
    const ranks = ["handed_over", "reserved", "expired"];
    expect(collectedInAll(handed([[9, 2]], ranks))).toBe(8);
    // Six items are out of the stock and two of them still wait: four people have theirs.
    expect(collectedInAll(handed([[9, 2]], ranks, { out: [4, 2], waiting: 2 }))).toBe(12);
  });

  it("are never fewer than none while one of the answers is a moment older", () => {
    expect(collectedInAll(handed([], [], { out: [1], waiting: 3 }))).toBe(0);
  });
});

describe("the rewards beside the number of all prizes", () => {
  const two: readonly Sold[] = [
    [40, 0],
    [20, 0],
  ];

  it("are told as they are when nothing small stands beside them", () => {
    expect(told(handed(two))).toEqual([40, 20]);
    expect(told(handed(two, given(8)))).toEqual([40, 20]);
  });

  it("do not give away how few prizes of the ranks or items of quests there are", () => {
    // 40 and 20 beside 63 in all would say 3.
    expect(told(handed(two, given(3)))).toEqual([40, "more"]);
    expect(told(handed(two, [], { out: [3], waiting: 0 }))).toEqual([40, "more"]);
  });

  it("hide a small one of their own as before, whatever else there is", () => {
    const three: readonly Sold[] = [...two, [2, 0]];
    expect(told(handed(three))).toEqual([40, "more", "fewer"]);
    expect(told(handed(three, given(3)))).toEqual([40, "more", "fewer"]);
    expect(told(handed(three, given(8)))).toEqual([40, "more", "fewer"]);
  });
});
