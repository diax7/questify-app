import type { Economy, QuestsAnalytics, SouvenirList, SponsorTagKind } from "@questify/shared";
import { describe, expect, it } from "vitest";
import type { Place } from "#src/lib/prizes.ts";
import { broughtBy } from "#src/lib/report-sponsors.ts";

const named = (en: string) => ({ ar: `${en} ع`, en });

const category = (id: string, done: Readonly<Record<string, number>>) => ({
  id,
  name: named(id),
  inOrder: false,
  quests: Object.entries(done).map(([quest, count]) => ({
    id: quest,
    title: named(quest),
    done: count,
    step: true,
    skipped: false,
  })),
});

const quests = (...categories: readonly ReturnType<typeof category>[]): QuestsAnalytics => ({
  joined: 90,
  categories: [...categories],
});

const economy = (sold: Readonly<Record<string, readonly [number, number]>>): Economy => ({
  earned: 0,
  spent: 0,
  unclaimed: 0,
  rewards: Object.entries(sold).map(([id, [redeemed, unclaimed]]) => ({
    id,
    name: named(id),
    price: 10,
    redeemed,
    unclaimed,
    stockLeft: 1,
    removed: false,
  })),
});

const souvenirs = (granted: Readonly<Record<string, number>>) =>
  ({
    rules: Object.entries(granted).map(([id, count]) => ({
      id,
      item: { name: named(id) },
      granted: count,
    })),
  }) as unknown as SouvenirList;

type Link = readonly [SponsorTagKind, string];

/** The names and the counts of a sponsor with these links. */
function told(figures: Parameters<typeof broughtBy>[0], links: readonly Link[]) {
  const brought = broughtBy(figures)({
    tags: links.map(([kind, targetId]) => ({ kind, targetId })),
  });
  return brought === null ? null : { ...brought, names: brought.names.map(({ en }) => en) };
}

const nothing = {
  quests: quests(),
  done: 0,
  economy: economy({}),
  souvenirs: souvenirs({}),
  results: { places: [] },
  items: 0,
};

describe("what a sponsor brought", () => {
  it("names everything it is linked to, the largest first, and counts each kind on its own", () => {
    const figures = {
      ...nothing,
      quests: quests(category("souk", { game: 17, stamps: 9 }), category("oasis", { stars: 11 })),
      economy: economy({ scarf: [9, 2] }),
      souvenirs: souvenirs({ frame: 27 }),
    };
    expect(
      told(figures, [
        ["souvenir", "frame"],
        ["reward", "scarf"],
        ["quest", "stars"],
        ["category", "souk"],
      ]),
    ).toEqual({
      names: ["souk", "stars", "scarf", "frame"],
      completions: 37,
      collected: 7,
      received: 27,
    });
  });

  it("counts a quest once, also when its category is linked as well", () => {
    const figures = { ...nothing, quests: quests(category("souk", { game: 17, stamps: 9 })) };
    const links: readonly Link[] = [
      ["category", "souk"],
      ["quest", "game"],
    ];
    expect(told(figures, links)?.completions).toBe(26);
  });

  it("leaves out one to four people", () => {
    const figures = { ...nothing, economy: economy({ scarf: [3, 1], pin: [2, 0] }) };
    expect(told(figures, [["reward", "scarf"]])).toMatchObject({
      completions: null,
      collected: "fewer",
      received: null,
    });
  });

  it("tells no sum that would give back the one count it hides", () => {
    // The paper says 17 and 19 beside "fewer than 5": a sum of 39 would say 3.
    const souk = category("souk", { game: 17, colors: 19, falcon: 3 });
    const oasis = category("oasis", { stars: 11, wish: 2 });
    const figures = { ...nothing, quests: quests(souk, oasis) };
    expect(told(figures, [["category", "souk"]])?.completions).toBe("more");
    expect(
      told(figures, [
        ["category", "souk"],
        ["category", "oasis"],
      ])?.completions,
    ).toBe(52);
  });

  it("tells no number that the list of rewards hides because of the prizes of the ranks", () => {
    // The paper says 40 and "5 or more" beside 63 in all: a 20 here would say 3.
    const cup = { prize: { id: "cup" }, prizeStatus: "handed_over" } as unknown as Place;
    const figures = {
      ...nothing,
      economy: economy({ scarf: [40, 0], pin: [20, 0] }),
      results: { places: [cup, cup, cup] },
    };
    expect(told(figures, [["reward", "pin"]])?.collected).toBe("more");
    expect(told(figures, [["reward", "scarf"]])?.collected).toBe(40);
  });

  it("says nothing of a sponsor that is linked to nothing, or only to what is gone", () => {
    expect(told(nothing, [])).toBeNull();
    expect(told(nothing, [["reward", "gone"]])).toBeNull();
  });
});
