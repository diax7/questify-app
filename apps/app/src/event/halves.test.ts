import { describe, expect, it } from "vitest";
import { halvesDealer, halvesOf, OWN } from "#src/event/halves.ts";

const ORDER = ["banner", "streak", "news", "photos", "sponsors", "links"] as const;

/** The parts of a usual evening on a tablet, in points. What is left out has nothing to show. */
const usual = (own: number, change: Readonly<Record<string, number>> = {}) =>
  new Map(
    Object.entries({
      [OWN]: own,
      banner: 340,
      streak: 66,
      news: 270,
      photos: 190,
      sponsors: 170,
      links: 128,
      ...change,
    }),
  );

const firstOf = (heights: ReadonlyMap<string, number>) => [...halvesOf(ORDER, heights).first];

/** Only these parts have something to show. */
const only = (parts: Readonly<Record<string, number>>) =>
  new Map<string, number>([OWN, ...ORDER].map((key) => [key, parts[key] ?? 0]));

describe("the two halves of a wide Home", () => {
  it("starts the second half with the organizer's first part, and puts the last ones under the player's own", () => {
    expect(firstOf(usual(400))).toEqual(["sponsors", "links"]);
    expect(firstOf(usual(900))).toEqual(["links"]);
    expect(firstOf(usual(1400))).toEqual([]);
  });

  it("reads like a newspaper where nothing is the player's own", () => {
    expect(firstOf(usual(0))).toEqual(["banner", "streak", "news"]);
    expect(firstOf(usual(0, { sponsors: 0, links: 0 }))).toEqual(["banner", "streak"]);
  });

  it("ends both halves near each other, and leaves none of them empty", () => {
    for (const own of [0, 90, 260, 700]) {
      const heights = usual(own);
      const { first, alone } = halvesOf(ORDER, heights);
      const high = (keys: readonly string[]) =>
        keys.reduce((all, key) => all + (heights.get(key) ?? 0), 0);
      const left = own + high([...first]);
      const right = high(ORDER.filter((key) => !first.has(key)));
      expect(Math.abs(left - right)).toBeLessThan(200);
      expect(alone).toBe(false);
    }
  });

  it("knows when one part is all there is, or when only the player's own is", () => {
    expect(halvesOf(ORDER, only({ links: 64 }))).toEqual({
      first: new Set(["links"]),
      alone: true,
    });
    expect(halvesOf(ORDER, only({ [OWN]: 500 }))).toEqual({ first: new Set(), alone: true });
    expect(halvesOf(ORDER, only({ [OWN]: 500, links: 64 })).alone).toBe(false);
  });
});

describe("dealing the parts out", () => {
  it("waits until every part has said how high it is, and then answers once", () => {
    const deal = halvesDealer();
    const heights = [...usual(400)];
    const answers = heights.map(([key, height]) => deal(ORDER, key, height));
    expect(answers.slice(0, -1).every((answer) => answer === null)).toBe(true);
    expect(answers.at(-1)).toEqual(halvesOf(ORDER, usual(400)));
    expect(deal(ORDER, "news", 640)).toBeNull();
    expect(deal(ORDER, OWN, 0)).toBeNull();
    expect(deal(ORDER, "banner", 0)).toBeNull();
    expect(deal(ORDER, "banner", 340)).toBeNull();
  });

  it("deals again when a part has something to show for the first time", () => {
    const deal = halvesDealer();
    for (const [key, height] of usual(0, { news: 0 })) deal(ORDER, key, height);
    expect(deal(ORDER, "news", 270)).toEqual(halvesOf(ORDER, usual(0)));
    expect(deal(ORDER, OWN, 300)).toEqual(halvesOf(ORDER, usual(300)));
    expect(deal(ORDER, OWN, 420)).toBeNull();
  });
});
