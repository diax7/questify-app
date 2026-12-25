import type { Economy } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { queuesOf } from "#src/lib/prize-queues.ts";
import type { Place } from "#src/lib/prizes.ts";

const reward = (unclaimed: number): Economy["rewards"][number] => ({
  id: `reward-${unclaimed}`,
  name: { ar: null, en: "Scarf" },
  price: 10,
  redeemed: 9,
  unclaimed,
  stockLeft: 1,
  removed: false,
});

const place = (prizeStatus: string): Place => ({
  rank: 1,
  enrollmentId: prizeStatus,
  player: { username: "traveler", avatar: "falcon" },
  score: 5,
  openFlags: 0,
  flagKinds: [],
  prize: { id: "cup", kind: "item", name: { ar: null, en: "Cup" } },
  prizeStatus,
});

describe("where prizes wait", () => {
  it("tells the shop, the ranks and the items of quests apart", () => {
    const economy = { unclaimed: 7, rewards: [reward(3), reward(1)] };
    const results = { places: [place("reserved"), place("handed_over"), place("reserved")] };
    expect(queuesOf(economy, results)).toEqual([
      { key: "shop", count: 4 },
      { key: "ranks", count: 2 },
      { key: "items", count: 1 },
    ]);
  });

  it("names only a place where somebody waits", () => {
    expect(queuesOf({ unclaimed: 2, rewards: [reward(2)] }, { places: [] })).toEqual([
      { key: "shop", count: 2 },
    ]);
    expect(queuesOf({ unclaimed: 0, rewards: [reward(0)] }, { places: [] })).toEqual([]);
  });

  it("never counts below nothing while one of the two answers is a moment older", () => {
    const results = { places: [place("reserved")] };
    expect(queuesOf({ unclaimed: 0, rewards: [] }, results)).toEqual([{ key: "ranks", count: 1 }]);
  });
});
