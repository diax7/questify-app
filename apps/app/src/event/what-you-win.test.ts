import { describe, expect, it } from "vitest";
import { fetchWinnings } from "#src/event/what-you-win.ts";
import { answered, answering, refused } from "#src/testing/answers.ts";

const prize = (rankFrom: number, rankTo = rankFrom) => ({
  rankFrom,
  rankTo,
  kind: "item",
  name: { ar: "جائزة", en: `Prize ${rankFrom}` },
});
const reward = (id: string) => ({
  id,
  name: { ar: "قهوة", en: id },
  price: 50,
  section: null,
  image: false,
});

describe("what a player can win", () => {
  it("reads the ranking's prizes in their order and six rewards at most (R4)", async () => {
    const rewards = ["a", "b", "c", "d", "e", "f", "g"].map(reward);
    const event = { prizes: [prize(4, 10), prize(1)], rewards };
    const session = answering(answered({ event }));
    const read = await fetchWinnings(session, "LAN 1");
    expect(read?.prizes.map((one) => one.rankFrom)).toEqual([1, 4]);
    expect(read?.rewards.map((one) => one.id)).toEqual(["a", "b", "c", "d", "e", "f"]);
  });

  it("is empty for an event without any, and unknown when the card has no answer", async () => {
    expect(await fetchWinnings(answering(answered({ event: {} })), "LANTERN")).toEqual({
      prizes: [],
      rewards: [],
    });
    expect(await fetchWinnings(answering(refused(404, "not_found")), "LANTERN")).toBeNull();
  });
});
