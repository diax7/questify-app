import { describe, expect, it } from "vitest";
import { leafOf } from "#src/explore/day-leaf.ts";

const event = (startsAt: string | null, endsAt: string | null, timezone = "Asia/Riyadh") => ({
  startsAt,
  endsAt,
  timezone,
});

describe("the calendar leaf of an event", () => {
  it("shows the days of one month over its name, with Western digits in both languages", () => {
    const market = event("2027-01-02T13:30:00Z", "2027-01-04T20:00:00Z");
    expect(leafOf(market, "en")).toEqual({ days: "2–4", month: "Jan" });
    expect(leafOf(market, "ar")).toEqual({ days: "2–4", month: "يناير" });
  });

  it("shows one day alone, in the event's own zone", () => {
    // 21:30 UTC is already the next day in Riyadh.
    const late = event("2026-12-24T21:30:00Z", "2026-12-25T18:00:00Z");
    expect(leafOf(late, "en")).toEqual({ days: "25", month: "Dec" });
    expect(leafOf({ ...late, timezone: "Europe/London" }, "en")?.days).toBe("24–25");
  });

  it("shows the first day of one that goes on into the next month or says no end", () => {
    expect(leafOf(event("2026-12-30T10:00:00Z", "2027-01-02T10:00:00Z"), "en")).toEqual({
      days: "30",
      month: "Dec",
    });
    expect(leafOf(event("2026-12-30T10:00:00Z", null), "en")?.days).toBe("30");
  });

  it("is not there without a date", () => {
    expect(leafOf(event(null, null), "en")).toBeNull();
  });
});
