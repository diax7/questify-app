import type {
  ActivityAnalytics,
  Economy,
  QuestsAnalytics,
  Report,
  TeamSponsor,
} from "@questify/shared";
import { describe, expect, it } from "vitest";
import {
  eveningOf,
  fitted,
  given,
  lastToCollect,
  mostDone,
  paperOf,
  peopleOf,
  stillRuns,
  tablesOf,
  TABLE_LINES,
  thanksTo,
  type Sources,
} from "#src/lib/report-sheet.ts";
import type { Shelf } from "#src/lib/reward-shelf.ts";
import type { Place, Results } from "#src/lib/prizes.ts";
import type { RewardView } from "#src/lib/rewards.ts";
import type { QuestList } from "#src/lib/room.ts";

const named = (en: string) => ({ ar: `${en} ع`, en });

const quests = (done: readonly number[]): QuestsAnalytics => ({
  joined: 90,
  categories: [
    {
      id: "c1",
      name: named("Trail"),
      inOrder: true,
      quests: done.map((count, index) => ({
        id: `q${index}`,
        title: named(`Quest ${index}`),
        done: count,
        step: true,
        skipped: false,
      })),
    },
  ],
});

type Sold = Readonly<{ redeemed: number; unclaimed?: number; removed?: boolean }>;

const economy = (sold: readonly Sold[]): Economy => ({
  earned: 900,
  spent: 300,
  unclaimed: 0,
  rewards: sold.map(({ redeemed, unclaimed = 0, removed = false }, index) => ({
    id: `r${index}`,
    name: named(`Reward ${index}`),
    price: 100,
    redeemed,
    unclaimed,
    stockLeft: 5,
    removed,
  })),
});

const shelf = (rewards: readonly Partial<RewardView>[]) => ({ rewards }) as unknown as Shelf;
const list = (types: Readonly<Record<string, string>>) =>
  ({
    categories: [{ quests: Object.entries(types).map(([id, type]) => ({ id, type })) }],
    focusQuestId: null,
  }) as unknown as QuestList;

const surveys = (count: number): Report["surveys"] => {
  const asked = {
    text: named("Would you come again"),
    kind: "rating",
    answered: 40,
    average: 4.5,
    choices: null,
    written: null,
  } as const;
  return Array.from({ length: count }, () => ({
    title: named("How was it"),
    responses: 40,
    questions: [asked, asked, asked],
  }));
};

const report = (change: Partial<Report>): Report => ({ surveys: [], ...change }) as Report;

/** Nothing was handed over but the rewards of the shop. */
const shopOnly = { results: { places: [] } as unknown as Results, items: 0, done: 0 };

const lines = ({ rows, more }: Readonly<{ rows: readonly unknown[]; more: number }>): number =>
  rows.length + (more > 0 ? 1 : 0);

const hour = (at: string, completions: number) => ({ at, completions, players: completions });

/** So many quests, and nothing finished that no list names. */
const finished = (done: readonly number[]) => ({
  quests: quests(done),
  done: done.reduce((sum, count) => sum + count, 0),
});

/** The first sheet of an event with these hours and these finished quests. */
const sheet = (
  series: ActivityAnalytics["series"],
  done: readonly number[],
  all = finished(done).done,
) =>
  paperOf({
    report: {
      event: { name: named("Trail"), startsAt: null, endsAt: null, zone: "UTC" },
      generatedAt: "2030-01-02T20:00:00Z",
      headline: { joined: 90, active: 40, activation: 44, returning: 2 },
    },
    activity: { unit: "hour", series },
    quests: quests(done),
    done: all,
    economy: economy([{ redeemed: 3 }]),
    list: list({}),
    shelf: shelf([]),
    sponsors: [],
    souvenirs: { rules: [] },
    prizes: { rankPrizes: false, prizes: [] },
    results: { state: "not_ended", places: [], claimUntil: null },
    items: 0,
  } as unknown as Sources);

/** The first places, each with a prize that is still at the desk, with its winner, or was not collected in time. */
const places = (prizes: readonly string[]) =>
  prizes.map((prizeStatus) => ({ prize: { id: "p1" }, prizeStatus })) as unknown as Place[];

const thanked = (sponsors: readonly TeamSponsor[]) =>
  thanksTo({
    sponsors,
    quests: quests([12]),
    economy: economy([]),
    souvenirs: { rules: [], due: 0, failed: 0, scanning: 0, archived: false },
    ...shopOnly,
  });

/** The rewards most people took home, of a shop that still shows these. */
const taken = (sold: Economy, inShop: readonly Partial<RewardView>[] = []) =>
  given({ economy: sold, shelf: shelf(inShop), ...shopOnly });

/** The people of an event that eight joined, and so many took part in. */
const people = (active: number) =>
  peopleOf({ headline: { joined: 8, active, activation: 50, returning: 6 } } as Report);

/** Whether an event of two days still runs at a moment. */
const runsAt = (generatedAt: string): boolean =>
  stillRuns({
    event: {
      name: named("Trail"),
      startsAt: "2030-01-01T10:00:00Z",
      endsAt: "2030-01-03T10:00:00Z",
      zone: "UTC",
    },
    generatedAt,
  });

describe("the short lists of the first sheet", () => {
  it("name the quests most people finished, each with the picture of its type", () => {
    const rows = mostDone(finished([12, 40, 3, 2, 8, 9, 20]), list({ q1: "scan_qr", q0: "quiz" }));
    expect(rows.map(({ id, count }) => [id, count])).toEqual([
      ["q1", 40],
      ["q6", 20],
      ["q0", 12],
      ["q5", 9],
      ["q4", 8],
    ]);
    expect(rows.map(({ art }) => art).slice(0, 3)).toEqual([
      "quest-scan",
      "backpack",
      "quest-quiz",
    ]);
  });

  it("leave out a number of one to four people, and what nobody finished", () => {
    expect(mostDone(finished([4, 0]), list({})).map(({ count }) => count)).toEqual(["fewer"]);
  });

  it("do not let the number of finished quests give a small one away", () => {
    const rows = mostDone(finished([40, 20, 3]), list({}));
    expect(rows.map(({ count }) => count)).toEqual([40, "more", "fewer"]);
  });

  it("count what was handed over, not what is only reserved", () => {
    const sold = economy([
      { redeemed: 30, unclaimed: 25 },
      { redeemed: 20, unclaimed: 1 },
      { redeemed: 6, unclaimed: 6 },
    ]);
    expect(taken(sold).map(({ id, count }) => [id, count])).toEqual([
      ["r1", 19],
      ["r0", 5],
    ]);
  });

  it("show a reward as the shop does, and one that has left it by its name", () => {
    const inShop = { id: "r0", name: named("Wallpapers"), kind: "digital", image: "i1" } as const;
    const [first, second] = taken(economy([{ redeemed: 30 }, { redeemed: 20 }]), [inShop]);
    expect(first?.reward.image).toBe("i1");
    expect(second?.reward).toEqual({
      name: named("Reward 1"),
      kind: "item",
      section: null,
      image: null,
    });
  });

  it("never let a hidden number be worked out from the total", () => {
    const rows = taken(economy([{ redeemed: 30 }, { redeemed: 20 }, { redeemed: 2 }]));
    expect(rows.map(({ count }) => count)).toEqual([30, "more", "fewer"]);
  });

  it("nor how few prizes of the first ranks are in that total, on either sheet", () => {
    const sold = economy([{ redeemed: 40 }, { redeemed: 20 }]);
    const results = {
      places: places(["handed_over", "handed_over", "handed_over"]),
    } as unknown as Results;
    const sources = { economy: sold, results, items: 0, done: 0 };
    const listed = given({ ...sources, shelf: shelf([]) });
    const tables = tablesOf({ ...sources, quests: quests([]), report: report({}) });
    expect(listed.map(({ count }) => count)).toEqual([40, "more"]);
    expect(tables.prizes.rows.map(({ collected }) => collected)).toEqual([40, "more"]);
  });

  it("thank every sponsor, the first ones with a mark and what they brought", () => {
    const sponsors = Array.from({ length: 12 }, (_, index) => ({
      id: `s${index}`,
      tags: index === 1 ? [{ kind: "quest", targetId: "q0" }] : [],
    })) as unknown as TeamSponsor[];
    const { marks, names } = thanked(sponsors);
    expect(marks).toHaveLength(10);
    expect(marks.slice(0, 2).map(({ brought }) => brought?.completions)).toEqual([undefined, 12]);
    expect(names.map(({ id }) => id)).toEqual(["s10", "s11"]);
    expect(thanked([])).toEqual({ marks: [], names: [] });
  });
});

describe("the evening", () => {
  const activity: ActivityAnalytics = {
    unit: "hour",
    series: [
      { at: "2030-01-01T18:00", completions: 5, players: 4 },
      { at: "2030-01-01T19:00", completions: 9, players: 6 },
    ],
  };
  const event = {
    name: named("Trail"),
    startsAt: "2030-01-01T14:00:00Z",
    endsAt: "2030-01-01T19:00:00Z",
    zone: "Asia/Riyadh",
  };
  const upTo = (generatedAt: string) =>
    eveningOf(activity, { event, generatedAt }).buckets.map(({ at, value }) => [
      at.slice(11),
      value,
    ]);

  it("goes on to the event's last hour, and not past it", () => {
    expect(upTo("2030-01-02T06:00:00Z")).toEqual([
      ["18:00", 5],
      ["19:00", 9],
      ["20:00", 0],
      ["21:00", 0],
    ]);
  });

  it("goes on to now while the event runs", () => {
    expect(upTo("2030-01-01T17:20:00Z")).toHaveLength(3);
  });
});

describe("the first sheet", () => {
  it("tells no total that stands for one to four", () => {
    const paper = sheet([hour("2030-01-01T18:00", 3)], [3]);
    expect([paper.done, paper.collected, paper.people.cameBack]).toEqual([
      "fewer",
      "fewer",
      "fewer",
    ]);
  });

  it("counts each player's first time of a quest, however often it was done again", () => {
    const again = [hour("2030-01-01T18:00", 90), hour("2030-01-01T19:00", 60)];
    expect(sheet(again, [40, 30]).done).toBe(70);
    // Hidden and deleted quests are in the number too, although no list names them.
    expect(sheet(again, [40, 30], 95).done).toBe(95);
  });

  it("never lets the total say how few finished a quest that no list names", () => {
    const paper = sheet([hour("2030-01-01T18:00", 90)], [40, 30], 73);
    expect([paper.done, paper.mostDone.map(({ count }) => count)]).toEqual([73, [40, "more"]]);
  });

  it("says how many people took part, and never the share of a number it does not tell", () => {
    expect(people(6)).toEqual({ joined: 8, tookPart: 6, percent: 50, cameBack: 6 });
    expect(people(4)).toEqual({ joined: 8, tookPart: "fewer", percent: null, cameBack: 6 });
  });

  it("says how far its numbers go while the event runs, not before and not after", () => {
    const moments = ["2030-01-01T09:00:00Z", "2030-01-01T10:00:00Z", "2030-01-03T10:00:00Z"];
    expect(moments.map(runsAt)).toEqual([false, true, false]);
  });

  it("says until when a rank prize can be collected, while one waits", () => {
    const now = { generatedAt: "2030-01-03T10:00:00Z" };
    const waits = {
      state: "revealed",
      claimUntil: "2030-01-07T17:00:00Z",
      places: places(["handed_over", "reserved"]),
    } as const;
    expect(lastToCollect(waits, now)).toBe(waits.claimUntil);
    expect(lastToCollect({ ...waits, state: "confirmed" }, now)).toBeNull();
    expect(lastToCollect({ ...waits, claimUntil: null }, now)).toBeNull();
    expect(lastToCollect({ ...waits, places: places(["handed_over"]) }, now)).toBeNull();
    expect(lastToCollect(waits, { generatedAt: waits.claimUntil })).toBeNull();
  });

  it("names more quests where the event's course says nothing that may be told", () => {
    const many = Array.from({ length: 12 }, () => 9);
    const quiet = sheet([hour("2030-01-01T18:00", 4), hour("2030-01-02T19:00", 3)], many);
    expect([quiet.course, quiet.mostDone.length]).toEqual([null, 8]);
    const busy = sheet([hour("2030-01-01T18:00", 40), hour("2030-01-01T19:00", 30)], many);
    expect([busy.course?.kind, busy.mostDone.length]).toEqual(["curve", 5]);
  });
});

describe("the tables", () => {
  it("keep every row while there is room, and say how many more there are", () => {
    expect(fitted([1, 2, 3], 3)).toEqual({ rows: [1, 2, 3], more: 0 });
    expect(fitted([1, 2, 3, 4], 3)).toEqual({ rows: [1, 2], more: 2 });
  });

  it.each([
    [3, 2, 0],
    [80, 40, 3],
    [80, 2, 0],
    [4, 60, 3],
    [0, 0, 0],
  ])("fit one sheet: %i quests, %i rewards, %i surveys", (many, prizes, asked) => {
    const tables = tablesOf({
      quests: quests(Array.from({ length: many }, () => 40)),
      economy: economy(Array.from({ length: prizes }, () => ({ redeemed: 30 }))),
      report: report({ surveys: surveys(asked) }),
      ...shopOnly,
    });
    expect(lines(tables.quests) + lines(tables.prizes) + asked * 4).toBeLessThanOrEqual(
      TABLE_LINES,
    );
    expect(lines(tables.prizes)).toBeGreaterThanOrEqual(Math.min(prizes, 9));
  });

  it("leave out a small number together with its share, and what is left of a removed reward", () => {
    const tables = tablesOf({
      quests: quests([45, 4]),
      economy: economy([
        { redeemed: 30, unclaimed: 2 },
        { redeemed: 9, removed: true },
      ]),
      report: report({}),
      ...shopOnly,
    });
    expect(tables.quests.rows.map(({ done, percent }) => [done, percent])).toEqual([
      ["more", null],
      ["fewer", null],
    ]);
    expect(
      tables.prizes.rows.map(({ collected, reserved, left }) => [collected, reserved, left]),
    ).toEqual([
      [28, "fewer", 5],
      [9, 0, undefined],
    ]);
  });
});
