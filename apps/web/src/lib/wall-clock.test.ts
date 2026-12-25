import { describe, expect, it } from "vitest";
import { between, isTime, later, movedEnd, movedStart, timeProblems } from "#src/lib/wall-clock.ts";

const HOUR = 3_600_000;
/** An evening of six hours. */
const evening = {
  startsAt: "2026-12-25T16:00",
  endsAt: "2026-12-25T22:00",
  lengthMs: 6 * HOUR,
};

describe("the sums on a wall clock", () => {
  it("know a time from what is half typed or impossible", () => {
    expect(["2026-12-25T16:00", "", "2026-12-25", "2026-13-01T10:00"].map(isTime)).toEqual([
      true,
      false,
      false,
      false,
    ]);
  });

  it("take a year that is only begun for no time", () => {
    // The field holds these while "2027" is typed over the year of a date that is there.
    const years = ["0002", "0020", "0202", "2027"];
    expect(years.map((year) => isTime(`${year}-12-25T16:00`))).toEqual([false, false, false, true]);
    expect(movedStart(evening, "0002-12-25T16:00").endsAt).toBe(evening.endsAt);
  });

  it("go over midnight and over the end of a month", () => {
    expect(later("2026-12-31T23:30", HOUR)).toBe("2027-01-01T00:30");
    expect(between("2026-12-31T23:30", "2027-01-01T00:30")).toBe(HOUR);
    expect(between("", "2027-01-01T00:30")).toBe(0);
  });
});

describe("the times of an event", () => {
  it("keep its length when the start moves", () => {
    expect(movedStart(evening, "2027-01-02T09:00")).toEqual({
      startsAt: "2027-01-02T09:00",
      endsAt: "2027-01-02T15:00",
    });
  });

  it("take a new length from the end", () => {
    const longer = { ...evening, ...movedEnd(evening, "2026-12-26T01:00") };
    expect(longer.lengthMs).toBe(9 * HOUR);
    expect(movedStart(longer, "2027-01-02T20:00").endsAt).toBe("2027-01-03T05:00");
  });

  it("keep the last good length while a time is being typed", () => {
    const halfway = { ...evening, ...movedStart(evening, "") };
    expect(halfway.endsAt).toBe(evening.endsAt);
    expect(movedStart(halfway, "2027-01-02T10:00").endsAt).toBe("2027-01-02T16:00");
    const wrong = { ...evening, ...movedEnd(evening, "2026-12-01T10:00") };
    expect(movedStart(wrong, "2027-01-02T10:00").endsAt).toBe("2027-01-02T16:00");
  });

  it("are wrong when one is missing or the end is not after the start", () => {
    expect(timeProblems(evening)).toEqual({});
    expect(timeProblems({ ...evening, startsAt: "" })).toEqual({
      startsAt: "events.invalid.startsAt",
    });
    expect(timeProblems({ ...evening, endsAt: "" })).toEqual({ endsAt: "events.invalid.endsAt" });
    expect(timeProblems({ ...evening, endsAt: evening.startsAt })).toEqual({
      endsAt: "events.invalid.endsAt",
    });
  });
});
