import { describe, expect, it } from "vitest";
import {
  MIN_GROUP_SIZE,
  groupCount,
  groupParts,
  sponsorRawSchema,
  sponsorTotals,
  sponsorTotalsSchema,
  type SponsorRaw,
} from "#src/analytics/sponsor";

const text = (en: string) => ({ ar: null, en });
const ID = "7d9f3f8e-2b1c-4c43-8f0e-0a2b9f9a1111";

/** How many ways there are to share the sum of `out` among counts of which only the side of five is known. */
const waysOf = (sum: number, out: readonly number[]): number => {
  const [one, ...others] = out;
  if (one === undefined) return sum === 0 ? 1 : 0;
  const few = one < MIN_GROUP_SIZE;
  const [least, most] = few ? [1, MIN_GROUP_SIZE - 1] : [MIN_GROUP_SIZE, sum];
  let ways = 0;
  for (let count = least; count <= most; count += 1) ways += waysOf(sum - count, others);
  return ways;
};

const readingsOf = (out: readonly number[]): "one" | "several" =>
  waysOf(
    out.reduce((all, count) => all + count, 0),
    out,
  ) > 1
    ? "several"
    : "one";

describe("groupCount", () => {
  it("leaves out one to four and keeps none, five and more", () => {
    expect(MIN_GROUP_SIZE).toBe(5);
    expect([0, 1, 4, 5, 6, 1200].map(groupCount)).toEqual([0, null, null, 5, 6, 1200]);
  });
});

describe("groupParts", () => {
  it("leaves out the smallest shown part with a single hidden one, so a total cannot give it back", () => {
    expect(groupParts([2, 9, 30])).toEqual([null, "more", 30]);
    expect(groupParts([30, 2, 9])).toEqual([30, null, "more"]);
    expect(groupParts([9, 2, 9])).toEqual(["more", null, "more"]);
  });

  it("hides nothing more when none or several are already hidden", () => {
    expect(groupParts([7, 9])).toEqual([7, 9]);
    expect(groupParts([1, 2, 9])).toEqual([null, null, 9]);
  });

  it("does not hide a zero, and hides nothing extra when the others are all zero", () => {
    expect(groupParts([3, 0, 0])).toEqual([null, 0, 0]);
    expect(groupParts([3, 0, 8])).toEqual([null, 0, "more"]);
  });

  it("takes along the next smallest while the total still says what is left out", () => {
    expect(groupParts([1, 5, 30])).toEqual([null, "more", "more"]);
    expect(groupParts([2, 5, 30])).toEqual([null, "more", 30]);
    expect(groupParts([1, 1, 30])).toEqual([null, null, "more"]);
    expect(groupParts([30, 4, 9, 4])).toEqual([30, null, "more", null]);
    expect(groupParts([1, 5, 5, 7, 30])).toEqual([null, "more", "more", "more", 30]);
  });

  it("leaves more than one reading of what is left out, as long as a count is left to take along", () => {
    const counts = Array.from({ length: 13 }, (_, count) => count);
    for (const first of counts) {
      for (const second of counts) {
        for (const third of counts) {
          const values = [first, second, third];
          const parts = groupParts(values);
          const out = values.filter((_, at) => typeof parts[at] !== "number");
          const shown = parts.some((part) => typeof part === "number" && part > 0);
          if (out.length > 0 && shown)
            expect([values, readingsOf(out)]).toEqual([values, "several"]);
        }
      }
    }
  });
});

describe("sponsorTotals", () => {
  const raw: SponsorRaw = {
    sponsor: { id: ID, name: text("Acme") },
    visits: 3,
    completions: 42,
    redemptions: 0,
    quests: [
      { id: ID, title: text("Stage"), players: 4 },
      { id: ID, title: text("Booth"), players: 5 },
    ],
    categories: [{ id: ID, name: text("Hall"), players: 0 }],
    rewards: [{ id: ID, name: text("Mug"), redeemed: 0 }],
    souvenirs: [
      { id: ID, name: text("Gold frame"), earned: 3 },
      { id: ID, name: text("Title"), earned: 40 },
      { id: ID, name: text("Unclaimed"), earned: 0 },
    ],
  };

  it("leaves out each count of one to four and keeps the rest, the sponsor name included", () => {
    const totals = sponsorTotals(raw);
    expect(totals).toMatchObject({ visits: null, completions: 42, redemptions: 0 });
    expect(totals.categories[0]?.players).toBe(0);
    expect(totals.sponsor.name.en).toBe("Acme");
  });

  const playersTold = (...counts: readonly number[]) =>
    sponsorTotals({
      ...raw,
      quests: counts.map((players) => ({ id: ID, title: text("Stage"), players })),
    }).quests.map((quest) => quest.players);

  it("tells the quests as parts of the completions, so a lone small one is not the total less the others", () => {
    expect(playersTold(4, 5)).toEqual([null, "more"]);
    expect(playersTold(4, 30, 8)).toEqual([null, 30, "more"]);
    expect(playersTold(4, 2, 36)).toEqual([null, null, 36]);
    expect(playersTold(12, 30)).toEqual([12, 30]);
  });

  it("does not say the number of such a quest again by a category that holds it alone", () => {
    const hall = { id: ID, name: text("Hall") };
    const { categories } = sponsorTotals({
      ...raw,
      categories: [
        { ...hall, players: 5 },
        { ...hall, players: 9 },
        { ...hall, players: 4 },
      ],
    });
    expect(categories.map((category) => category.players)).toEqual(["more", 9, null]);
  });

  it("does so for every quest that is told as more", () => {
    const { quests, categories } = sponsorTotals({
      ...raw,
      quests: [1, 5, 30, 40].map((players) => ({ id: ID, title: text("Stage"), players })),
      categories: [5, 30, 40].map((players) => ({ id: ID, name: text("Hall"), players })),
    });
    expect(quests.map((quest) => quest.players)).toEqual([null, "more", "more", 40]);
    expect(categories.map((category) => category.players)).toEqual(["more", "more", 40]);
  });

  it("floors each souvenir's count on its own, because no total is shown beside them (T-507c)", () => {
    expect(sponsorTotals(raw).souvenirs.map((souvenir) => souvenir.earned)).toEqual([null, 40, 0]);
  });

  it("refuses a database answer without the souvenirs, or with a player in one", () => {
    const { souvenirs: _souvenirs, ...without } = raw;
    expect(sponsorRawSchema.safeParse(without).success).toBe(false);
    const named = { ...raw, souvenirs: [{ id: ID, name: text("X"), earned: 1, player: "p" }] };
    expect(sponsorRawSchema.safeParse(named).success).toBe(false);
  });

  it("is a shape the response schema accepts, and nothing about a player fits it", () => {
    expect(sponsorTotalsSchema.parse(sponsorTotals(raw))).toEqual(sponsorTotals(raw));
    expect(sponsorTotalsSchema.safeParse({ ...sponsorTotals(raw), visits: "more" }).success).toBe(
      false,
    );
    expect(sponsorTotalsSchema.safeParse({ ...sponsorTotals(raw), username: "x" }).success).toBe(
      false,
    );
  });

  it("shows every figure as zero for a sponsor with nothing tagged", () => {
    const empty = sponsorTotals({
      ...raw,
      visits: 0,
      completions: 0,
      quests: [],
      categories: [],
      rewards: [],
      souvenirs: [],
    });
    expect(empty).toMatchObject({
      visits: 0,
      completions: 0,
      redemptions: 0,
      quests: [],
      rewards: [],
      souvenirs: [],
    });
  });
});
