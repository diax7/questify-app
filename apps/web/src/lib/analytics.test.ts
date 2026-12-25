import type { QuestsAnalytics } from "@questify/shared";
import { describe, expect, it } from "vitest";
import {
  PANEL_ROWS,
  axisTicks,
  bucketLabel,
  cameBy,
  hardestOf,
  percentOf,
  popularity,
  routesOf,
  sourceRows,
} from "#src/lib/analytics.ts";

type Category = QuestsAnalytics["categories"][number];
type Step = Category["quests"][number];

const text = (en: string) => ({ ar: null, en });
const step = (id: string, done: number, extra: Partial<Step> = {}): Step => ({
  id,
  title: text(id),
  done,
  step: true,
  skipped: false,
  ...extra,
});
const category = (id: string, inOrder: boolean, quests: Step[]): Category => ({
  id,
  name: text(id),
  inOrder,
  quests,
});

describe("percentOf", () => {
  it("rounds to a whole percent, caps at 100 and gives no value without a whole", () => {
    expect(percentOf(640, 1000)).toBe(64);
    expect(percentOf(1, 3)).toBe(33);
    expect(percentOf(5, 3)).toBe(100);
    expect(percentOf(0, 10)).toBe(0);
    expect(percentOf(0, 0)).toBeNull();
  });
});

const SOURCES = {
  code: 4,
  qr: 3,
  link: 2,
  public_list: 1,
  invite: 5,
  operator: 6,
  rehearsal: 7,
  other: 8,
};

describe("sourceRows", () => {
  it("lists the five sources and folds the rest into one row, so the rows add up", () => {
    const rows = sourceRows(SOURCES);
    expect(rows.map((row) => row.key)).toEqual([
      "code",
      "qr",
      "link",
      "publicList",
      "invite",
      "other",
    ]);
    expect(rows.at(-1)?.count).toBe(21);
    expect(rows.reduce((sum, row) => sum + row.count, 0)).toBe(36);
  });
});

describe("cameBy", () => {
  it("leaves out the ways nobody came and begins with the one that brought most", () => {
    const some = { ...SOURCES, qr: 0, invite: 0, public_list: 9, operator: 0, rehearsal: 0 };
    expect(cameBy(some).map(({ key, count }) => [key, count])).toEqual([
      ["publicList", 9],
      ["other", 8],
      ["code", 4],
      ["link", 2],
    ]);
  });
});

/** The only route of an event with these steps. */
const routeOf = (...steps: Step[]) =>
  routesOf({ joined: 200, categories: [category("route", true, steps)] })[0];

describe("routesOf", () => {
  it("counts every step against the first and says after which one the most stopped", () => {
    const route = routeOf(step("a", 100), step("b", 80), step("c", 30), step("d", 25));
    expect(route?.steps.map(({ done }) => done)).toEqual([100, 80, 30, 25]);
    expect(route?.steps.map(({ share }) => share)).toEqual([1, 0.8, 0.3, 0.25]);
    expect(route?.steps.map(({ stopped }) => stopped)).toEqual([
      null,
      { count: 50, of: 80 },
      null,
      null,
    ]);
    expect(route?.lost).toBe(50);
  });

  it("takes the first of two equal losses", () => {
    const route = routeOf(step("a", 90), step("b", 60), step("c", 30));
    expect(route?.steps.map(({ stopped }) => stopped?.count ?? null)).toEqual([30, null, null]);
  });

  it("shows zero at every step and no loss where nobody has begun", () => {
    const route = routeOf(step("a", 0), step("b", 0));
    expect(route?.steps.map(({ done, share }) => [done, share])).toEqual([
      [0, 0],
      [0, 0],
    ]);
    expect(route?.steps.every(({ stopped }) => stopped === null)).toBe(true);
    expect(route?.lost).toBe(0);
  });

  it("passes over a skipped step and leaves out a flash quest", () => {
    const route = routeOf(
      step("a", 100),
      step("broken", 0, { skipped: true }),
      step("flash", 3, { step: false }),
      step("b", 70),
    );
    expect(route?.steps.map(({ id }) => id)).toEqual(["a", "broken", "b"]);
    expect(route?.steps[0]?.stopped).toEqual({ count: 30, of: 100 });
    expect(route?.lost).toBe(30);
  });

  it("measures by the first step that was not skipped, and never past it", () => {
    const route = routeOf(step("broken", 0, { skipped: true }), step("a", 5), step("b", 9));
    expect(route?.steps.map(({ share }) => share)).toEqual([0, 1, 1]);
    expect(route?.lost).toBe(0);
  });

  it("are the categories in order that have a next step", () => {
    const categories = [
      category("free", false, [step("f1", 90), step("f2", 1)]),
      category("short", true, [step("s1", 9)]),
      category("flash", true, [step("x1", 9), step("x2", 3, { step: false })]),
      category("trail", true, [step("t1", 9), step("t2", 3)]),
    ];
    expect(routesOf({ joined: 90, categories }).map(({ id }) => id)).toEqual(["trail"]);
  });
});

describe("hardestOf", () => {
  const small = category("small", true, [step("s1", 50), step("s2", 45)]);
  const big = category("big", true, [step("b1", 90), step("b2", 20)]);
  const quiet = category("quiet", true, [step("q1", 0), step("q2", 0)]);

  it("is the route that lost the most", () => {
    const routes = routesOf({ joined: 100, categories: [small, big, quiet] });
    expect(hardestOf(routes)?.id).toBe("big");
  });

  it("is the first one while nobody stopped anywhere, and none without a route", () => {
    const even = category("even", true, [step("e1", 4), step("e2", 4)]);
    expect(hardestOf(routesOf({ joined: 9, categories: [quiet, even] }))?.id).toBe("quiet");
    expect(hardestOf([])).toBeUndefined();
  });
});

const quests = (count: number) =>
  Array.from({ length: count }, (_, index) => step(`q${index}`, 100 - index * 10));

describe("popularity", () => {
  it("lists the most popular and the least popular among the rest, never the same quest twice", () => {
    const { all, most, least } = popularity({
      joined: 100,
      categories: [category("c", false, quests(8))],
    });
    expect(all).toHaveLength(8);
    expect(most.map((row) => row.id)).toEqual(["q0", "q1", "q2", "q3", "q4"]);
    expect(least.map((row) => row.id)).toEqual(["q7", "q6", "q5"]);
    expect(most.length).toBeLessThanOrEqual(PANEL_ROWS);
  });

  it("has no least popular list while every quest is in the most popular one", () => {
    const { most, least } = popularity({
      joined: 10,
      categories: [category("c", false, quests(4))],
    });
    expect(most).toHaveLength(4);
    expect(least).toEqual([]);
  });

  it("takes each rate over the players joined, and none without players", () => {
    const rows = popularity({ joined: 4, categories: [category("c", false, [step("a", 1)])] }).all;
    expect(rows[0]?.percent).toBe(25);
    expect(
      popularity({ joined: 0, categories: [category("c", false, [step("a", 0)])] }).all[0]?.percent,
    ).toBeNull();
  });
});

describe("axisTicks", () => {
  it("runs from 0 past the largest value in whole numbers, at most five ticks", () => {
    expect(axisTicks(0)).toEqual([0, 1]);
    expect(axisTicks(1)).toEqual([0, 1]);
    expect(axisTicks(3)).toEqual([0, 1, 2, 3]);
    expect(axisTicks(1240)).toEqual([0, 500, 1000, 1500]);
    expect(axisTicks(50_000)).toEqual([0, 20_000, 40_000, 60_000]);
    for (const max of [7, 19, 88, 640, 9_999, 123_456]) {
      const ticks = axisTicks(max);
      expect(ticks.at(-1) ?? 0).toBeGreaterThanOrEqual(max);
      expect(ticks.length).toBeLessThanOrEqual(6);
      expect(ticks.every((tick) => Number.isInteger(tick))).toBe(true);
    }
  });
});

describe("bucketLabel", () => {
  it("labels a bucket in the event's clock with Western digits in both languages", () => {
    expect(bucketLabel("2026-10-31T14:00", "hour", "en", false)).toBe("31 Oct, 14:00");
    expect(bucketLabel("2026-10-31T14:00", "day", "en", true)).toBe("31 Oct 2026");
    expect(bucketLabel("2026-10-31T09:00", "hour", "ar", true)).toMatch(/^31 .+ 2026.*09:00$/u);
    expect(bucketLabel("2026-10-31T09:00", "hour", "ar", true)).not.toMatch(/[٠-٩]/u);
  });
});
