import { describe, expect, it } from "vitest";
import type { Activity } from "#src/lib/activity.ts";
import { courseOf, curveOf, softLine } from "#src/lib/report-curve.ts";

/** Hour after hour from `start` on. */
const hours = (start: string, values: readonly number[]): Activity => ({
  unit: "hour",
  buckets: values.map((value, index) => ({
    at: new Date(Date.parse(`${start}:00Z`) + index * 3_600_000).toISOString().slice(0, 16),
    value,
  })),
});

/** From six in the evening on each day: what was finished in each hour, and silence until the next evening. */
const evenings = (...days: readonly (readonly number[])[]): Activity =>
  hours(
    "2030-01-01T18:00",
    days.flatMap((day) => [...day, ...Array.from({ length: 24 - day.length }, () => 0)]),
  );

/** As many days of a long event, each with more than the one before. */
const manyDays = (count: number): Activity => ({
  unit: "day",
  buckets: Array.from({ length: count }, (_, index) => ({
    at: `2030-01-${String(index + 1).padStart(2, "0")}T00:00`,
    value: 20 + index,
  })),
});

const daysOf = (activity: Activity) => {
  const course = courseOf(activity);
  return course?.kind === "days"
    ? course.days.map(({ at, count, height }) => [at.slice(5, 10), count, height])
    : course?.kind;
};

describe("the curve of an event", () => {
  it("is nothing before there are two hours with something in them", () => {
    expect(curveOf(hours("2030-01-01T18:00", []))).toBeNull();
    expect(curveOf(hours("2030-01-01T18:00", [12]))).toBeNull();
    expect(curveOf(hours("2030-01-01T18:00", [0, 0, 0]))).toBeNull();
  });

  it("runs from edge to edge and names its busiest hour", () => {
    const curve = curveOf(hours("2030-01-01T18:00", [10, 40, 25]));
    expect(curve?.spots.map(({ x }) => x)).toEqual([0, 50, 100]);
    expect(curve?.ticks.at(-1)).toBe(40);
    expect(curve?.peak).toEqual({ x: 50, y: 0, at: "2030-01-01T19:00", value: 40 });
    expect(curve?.byDay).toBe(false);
    expect(curve?.days).toEqual([]);
  });

  it("writes every day over its own hours when there are several", () => {
    const curve = curveOf(
      hours(
        "2030-01-01T20:00",
        Array.from({ length: 29 }, () => 7),
      ),
    );
    expect(curve?.byDay).toBe(true);
    // The third day has only its first hour yet: a line where it begins, and no room for its name.
    expect(curve?.names.map(({ at }) => at.slice(0, 10))).toEqual(["2030-01-01", "2030-01-02"]);
    expect(curve?.days).toHaveLength(2);
    expect(curve?.days[0]).toBeCloseTo((4 / 28) * 100);
  });

  it("never has more names than there is room for", () => {
    const evening = curveOf(
      hours(
        "2030-01-01T08:00",
        Array.from({ length: 15 }, () => 7),
      ),
    );
    expect(evening?.names.length).toBeLessThanOrEqual(7);
    const month: Activity = {
      unit: "day",
      buckets: Array.from({ length: 30 }, (_, index) => ({
        at: `2030-01-${String(index + 1).padStart(2, "0")}T00:00`,
        value: index,
      })),
    };
    expect(curveOf(month)?.names.length).toBeLessThanOrEqual(7);
    expect(curveOf(month)?.byDay).toBe(true);
  });
});

describe("a number of one to four on the curve", () => {
  const curve = curveOf(hours("2030-01-01T18:00", [12, 4, 30, 0, 1, 9]));

  it("lies on the base like none at all, and the base says so", () => {
    expect(curve?.spots.map(({ y }) => y).filter((y) => y === 100)).toHaveLength(3);
    expect(curve?.hides).toBe(true);
    expect(curveOf(hours("2030-01-01T18:00", [12, 0, 30]))?.hides).toBe(false);
  });

  it("is no number at its side, and never its peak", () => {
    expect(curve?.ticks.filter((tick) => tick > 0 && tick < 5)).toEqual([]);
    expect(curveOf(hours("2030-01-01T18:00", [4, 3, 4]))).toBeNull();
  });

  it("leaves no curve when it would hide much of what was done", () => {
    expect(curveOf(hours("2030-01-01T18:00", [5, 4, 6, 4, 3]))).toBeNull();
  });
});

describe("how the event went", () => {
  it("is told hour by hour where the hours are large enough", () => {
    expect(courseOf(evenings([12, 40, 25, 3]))).toMatchObject({ kind: "curve", hourly: true });
  });

  it("is told day by day where they are not, every day in its place", () => {
    expect(daysOf(evenings([2, 4, 4], [1, 2, 2], [1, 3, 4]))).toEqual([
      ["01-01", 10, 100],
      ["01-02", 5, 50],
      ["01-03", 8, 80],
      ["01-04", 0, 0],
    ]);
  });

  it("gives a day of one to four words and no bar, also where the total would give it away", () => {
    expect(daysOf(evenings([4, 4, 4], [2, 1], [1], [3, 3, 4]))).toEqual([
      ["01-01", 12, 100],
      ["01-02", "fewer", null],
      ["01-03", "fewer", null],
      ["01-04", 10, (10 / 12) * 100],
      ["01-05", 0, 0],
    ]);
    expect(daysOf(evenings([4, 4, 4], [2, 1], [3, 3, 4], [4, 4, 1]))?.slice(0, 4)).toEqual([
      ["01-01", 12, 100],
      ["01-02", "fewer", null],
      ["01-03", 10, (10 / 12) * 100],
      ["01-04", "more", null],
    ]);
  });

  it("is not told at all when fewer than two days are left to compare", () => {
    expect(courseOf(evenings([2, 4, 4], [2]))).toBeNull();
    expect(courseOf(evenings([2, 1, 2]))).toBeNull();
    expect(courseOf(hours("2030-01-01T18:00", []))).toBeNull();
  });

  it("is a curve of its days again when there are more than ten", () => {
    expect(courseOf(manyDays(9))).toMatchObject({ kind: "days" });
    expect(courseOf(manyDays(20))).toMatchObject({ kind: "curve", hourly: false });
  });
});

describe("the soft line", () => {
  it("goes through every spot", () => {
    const path = softLine([
      { x: 0, y: 100 },
      { x: 50, y: 0 },
      { x: 100, y: 60 },
    ]);
    expect(path.startsWith("M0 100")).toBe(true);
    expect(path).toContain(" 50 0 ");
    expect(path.endsWith("100 60")).toBe(true);
  });

  it("stays between the heights of two neighbours", () => {
    const spots = [100, 100, 20, 0, 90, 100].map((y, index) => ({ x: index * 20, y }));
    const heights = [...softLine(spots).matchAll(/[MC ][\d.-]+ (-?[\d.]+)/gu)].map(([, y]) =>
      Number(y),
    );
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...heights)).toBeLessThanOrEqual(100);
  });

  it("is empty without spots", () => {
    expect(softLine([])).toBe("");
  });
});
