import { describe, expect, it } from "vitest";
import {
  daysWith,
  joinsOf,
  namesOf,
  pointsOf,
  questsOf,
  sideBySide,
  todayOf,
  viewsOf,
  withQuietOnes,
  type Activity,
} from "#src/lib/activity.ts";

const hour = (at: string, value: number) => ({ at: `2026-12-24T${at}`, value });
const day = (at: string, value: number) => ({ at: `2026-12-${at}T00:00`, value });

/** A line of so many hours from one on. */
const hours = (from: string, count: number): Activity => ({
  unit: "hour",
  buckets: Array.from({ length: count }, (_, index) => ({
    at: new Date(Date.parse(`${from}:00Z`) + index * 3_600_000).toISOString().slice(0, 16),
    value: 1,
  })),
});

const textsOf = (activity: Activity, language: "ar" | "en" = "en") =>
  namesOf(activity, language).names.map(({ text }) => text);

/** Each line's name, its step and its numbers. */
const seen = (lines: ReturnType<typeof viewsOf<string>>["all"] | null) =>
  lines?.map(({ title, activity: { unit, buckets } }) => [
    title,
    unit,
    buckets.map(({ value }) => value),
  ]) ?? null;

describe("how many joined in each hour", () => {
  it("is the difference between the running counts", () => {
    expect(
      joinsOf({
        unit: "hour",
        series: [
          { at: "2026-12-24T18:00", joined: 40 },
          { at: "2026-12-24T19:00", joined: 95 },
        ],
      }),
    ).toEqual({ unit: "hour", buckets: [hour("18:00", 40), hour("19:00", 55)] });
  });
});

describe("the quests finished in each hour", () => {
  it("are the completions, not the players", () => {
    expect(
      questsOf({
        unit: "hour",
        series: [{ at: "2026-12-24T18:00", completions: 12, players: 5 }],
      }),
    ).toEqual({ unit: "hour", buckets: [hour("18:00", 12)] });
  });
});

describe("the quiet hours", () => {
  const some = { unit: "hour", buckets: [hour("18:00", 4), hour("21:00", 2)] } as const;

  it("are there as zeros, up to the hour it is now", () => {
    expect(withQuietOnes(some, "2026-12-24T22:41").buckets).toEqual([
      hour("18:00", 4),
      hour("19:00", 0),
      hour("20:00", 0),
      hour("21:00", 2),
      hour("22:00", 0),
    ]);
  });

  it("end with the last one that has something when the event is over", () => {
    expect(withQuietOnes(some, null).buckets).toHaveLength(4);
  });

  it("never cut off an hour that lies after the clock of this device", () => {
    expect(withQuietOnes(some, "2026-12-24T18:10").buckets).toHaveLength(4);
  });

  it("step by the day or the week in a longer event", () => {
    const days = [
      { at: "2026-12-30T00:00", value: 1 },
      { at: "2027-01-01T00:00", value: 3 },
    ];
    expect(withQuietOnes({ unit: "day", buckets: days }, null).buckets).toEqual([
      days[0],
      { at: "2026-12-31T00:00", value: 0 },
      days[1],
    ]);
    const weeks = [
      { at: "2026-12-07T00:00", value: 1 },
      { at: "2026-12-21T00:00", value: 3 },
    ];
    expect(withQuietOnes({ unit: "week", buckets: weeks }, null).buckets).toHaveLength(3);
  });

  it("are none where nothing has happened yet", () => {
    expect(withQuietOnes({ unit: "hour", buckets: [] }, "2026-12-24T18:10").buckets).toEqual([]);
  });
});

describe("today", () => {
  const buckets = [
    { at: "2026-12-23T23:00", value: 1 },
    { at: "2026-12-24T00:00", value: 2 },
  ];

  it("is the event's own day", () => {
    expect(todayOf({ unit: "hour", buckets }, "2026-12-24T09:30").buckets).toEqual([buckets[1]]);
  });

  it("is nothing where the event is counted by the day", () => {
    expect(todayOf({ unit: "day", buckets }, "2026-12-24T09:30").buckets).toEqual([]);
  });
});

describe("the days something happened on", () => {
  it("leave out a day on which nothing did", () => {
    const buckets = [
      { at: "2026-12-22T00:00", value: 0 },
      { at: "2026-12-23T23:00", value: 1 },
      hour("00:00", 2),
      hour("18:00", 1),
    ];
    expect(daysWith({ unit: "hour", buckets })).toBe(2);
    expect(daysWith({ unit: "hour", buckets: [] })).toBe(0);
  });
});

describe("two lines beside each other", () => {
  const quests: Activity = {
    unit: "hour",
    buckets: [
      { at: "2026-12-20T22:00", value: 2 },
      { at: "2026-12-20T23:00", value: 1 },
      { at: "2026-12-21T18:00", value: 4 },
    ],
  };

  it("are both counted in the longer step", () => {
    const joins: Activity = { unit: "day", buckets: [day("20", 8), day("21", 2)] };
    expect(sideBySide([quests, joins], null)).toEqual([
      { unit: "day", buckets: [day("20", 3), day("21", 4)] },
      joins,
    ]);
  });

  it("put the days of a week on its Monday", () => {
    // 21 December 2026 is a Monday.
    const joins: Activity = { unit: "week", buckets: [day("14", 5), day("21", 1)] };
    const days: Activity = { unit: "day", buckets: [day("18", 3), day("20", 4), day("21", 6)] };
    expect(sideBySide([days, joins, quests], null).map(({ buckets }) => buckets)).toEqual([
      [day("14", 7), day("21", 6)],
      joins.buckets,
      [day("14", 3), day("21", 4)],
    ]);
  });

  it("run over the same hours, the silent ones as zeros", () => {
    const [first, second] = sideBySide(
      [
        { unit: "hour", buckets: [hour("18:00", 4), hour("19:00", 1)] },
        { unit: "hour", buckets: [hour("16:00", 9)] },
      ],
      "2026-12-24T20:15",
    );
    expect(first?.buckets.map(({ value }) => value)).toEqual([0, 0, 4, 1, 0]);
    expect(second?.buckets.map(({ value }) => value)).toEqual([9, 0, 0, 0, 0]);
    expect(first?.buckets.map(({ at }) => at)).toEqual(second?.buckets.map(({ at }) => at));
  });

  it("leave one empty in which nothing has happened", () => {
    const nothing: Activity = { unit: "week", buckets: [] };
    const some: Activity = { unit: "hour", buckets: [hour("18:00", 4)] };
    expect(sideBySide([nothing, some], null)).toEqual([{ unit: "hour", buckets: [] }, some]);
    expect(sideBySide([nothing], "2026-12-24T20:15")).toEqual([{ unit: "hour", buckets: [] }]);
  });
});

describe("what the lines of an event show", () => {
  const done = {
    title: "done",
    activity: {
      unit: "hour",
      buckets: [
        { at: "2026-12-23T21:00", value: 7 },
        { at: "2026-12-24T01:00", value: 3 },
      ],
    },
  } as const;
  const daily = {
    title: "joined",
    activity: {
      unit: "day",
      buckets: [
        { at: "2026-12-22T00:00", value: 5 },
        { at: "2026-12-24T00:00", value: 2 },
      ],
    },
  } as const;
  it("is all of it by the day, and today only what is counted by the hour", () => {
    const { all, today } = viewsOf([done, daily], "2026-12-24T02:10");
    expect(seen(all)).toEqual([
      ["done", "day", [0, 7, 3]],
      ["joined", "day", [5, 0, 2]],
    ]);
    // As many hours as there are days: they are still something else.
    expect(seen(today)).toEqual([["done", "hour", [0, 3, 0]]]);
  });

  it("is no today on the first day, in its first hour, and once the event is over", () => {
    const first = {
      title: "done",
      activity: { unit: "hour", buckets: [hour("18:00", 4)] },
    } as const;
    expect(viewsOf([first], "2026-12-24T20:10").today).toBeNull();
    expect(viewsOf([done], "2026-12-25T00:10").today).toBeNull();
    expect(viewsOf([done, daily], null).today).toBeNull();
  });

  it("leaves out a line with one point", () => {
    const first = {
      title: "done",
      activity: { unit: "hour", buckets: [hour("18:00", 4)] },
    } as const;
    expect(viewsOf([first], "2026-12-24T18:10").all).toEqual([]);
  });
});

describe("the names under the line", () => {
  it("are round hours of the clock while all of it is one day", () => {
    expect(textsOf(hours("2026-12-24T00:00", 13))).toEqual([
      "00:00",
      "03:00",
      "06:00",
      "09:00",
      "12:00",
    ]);
    expect(textsOf(hours("2026-12-24T17:00", 4))).toEqual(["17:00", "18:00", "19:00", "20:00"]);
    expect(textsOf(hours("2026-12-24T00:00", 24))).toHaveLength(6);
    expect(namesOf(hours("2026-12-24T17:00", 4), "en").cuts).toEqual([]);
  });

  it("are the days over their own hours when there are several, with a cut where each begins", () => {
    const { names, cuts } = namesOf(hours("2026-12-23T22:00", 28), "ar");
    expect(names).toEqual([
      { x: Date.UTC(2026, 11, 23, 22, 30), text: "23 ديسمبر" },
      { x: Date.UTC(2026, 11, 24, 11, 30), text: "24 ديسمبر" },
      { x: Date.UTC(2026, 11, 25, 0, 30), text: "25 ديسمبر" },
    ]);
    expect(cuts).toEqual([Date.UTC(2026, 11, 24), Date.UTC(2026, 11, 25)]);
  });

  it("are some of the days or weeks where each of them is one point", () => {
    const days: Activity = {
      unit: "day",
      buckets: Array.from({ length: 9 }, (_, index) => ({
        at: `2026-12-1${index}T00:00`,
        value: 1,
      })),
    };
    expect(textsOf(days)).toEqual(["10 Dec", "13 Dec", "16 Dec"]);
    expect(namesOf(days, "en").cuts).toEqual([]);
    expect(textsOf({ unit: "week", buckets: days.buckets.slice(0, 2) })).toHaveLength(2);
  });

  it("are none without a point", () => {
    expect(namesOf({ unit: "hour", buckets: [] }, "en")).toEqual({ names: [], cuts: [] });
  });
});

describe("the points of the line", () => {
  const before = { at: "2026-12-23T23:00", value: 1 };

  it("carry their time in full for the readout and in short for the axis", () => {
    const points = pointsOf({ unit: "hour", buckets: [before, hour("18:00", 12)] }, "en");
    expect(points[1]).toEqual({
      x: Date.UTC(2026, 11, 24, 18),
      value: 12,
      label: "24 Dec 2026, 18:00",
      short: "24 Dec, 18:00",
    });
  });

  it("say the hour alone on the axis when all of them lie on one day", () => {
    const points = pointsOf({ unit: "hour", buckets: [hour("00:00", 0), hour("18:00", 12)] }, "ar");
    expect(points.map(({ short }) => short)).toEqual(["00:00", "18:00"]);
    expect(points[1]?.label).toBe("24 ديسمبر 2026، 18:00");
  });

  it("keep their day where one point is a day", () => {
    const [point] = pointsOf({ unit: "day", buckets: [before] }, "en");
    expect(point?.short).toBe("23 Dec");
  });
});
