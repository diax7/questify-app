import { describe, expect, it } from "vitest";
import { whenOf } from "#src/lib/invitation-when.ts";

const NOW = new Date("2026-12-24T12:00:00Z");
const runs = (startsAt: string, endsAt: string, timezone = "Asia/Riyadh") => ({
  startsAt,
  endsAt,
  timezone,
});

describe("when an event is, on its invitation", () => {
  it("writes one day with its weekday, and its hours under it", () => {
    const day = runs("2026-12-24T13:00:00Z", "2026-12-24T20:00:00Z");
    expect(whenOf(day, NOW, "en")).toEqual({
      days: "Thursday 24 December",
      hours: "16:00 – 23:00 (Riyadh time)",
    });
    expect(whenOf(day, NOW, "ar")).toEqual({
      days: "الخميس، 24 ديسمبر",
      hours: "16:00 – 23:00 (بتوقيت الرياض)",
    });
  });

  it("keeps an evening that runs past midnight on its own day", () => {
    const evening = runs("2026-12-24T13:00:00Z", "2026-12-24T22:30:00Z");
    expect(whenOf(evening, NOW, "en")).toEqual({
      days: "Thursday 24 December",
      hours: "16:00 – 01:30 (Riyadh time)",
    });
  });

  it("writes several days as a span, with the weekday at each hour", () => {
    const days = runs("2026-12-23T13:00:00Z", "2026-12-25T20:30:00Z");
    expect(whenOf(days, NOW, "en")).toEqual({
      days: "23 – 25 December",
      hours: "Wed 16:00 – Fri 23:30 (Riyadh time)",
    });
    expect(whenOf(days, NOW, "ar")).toEqual({
      days: "23–25 ديسمبر",
      hours: "الأربعاء 16:00 – الجمعة 23:30 (بتوقيت الرياض)",
    });
  });

  it("counts a whole day and night as two days", () => {
    const long = runs("2026-12-24T01:00:00Z", "2026-12-25T01:30:00Z");
    expect(whenOf(long, NOW, "en").days).toBe("24 – 25 December");
  });

  it("names the year when it is not this one", () => {
    const next = runs("2027-01-02T13:30:00Z", "2027-01-04T20:00:00Z");
    expect(whenOf(next, NOW, "en").days).toBe("2 – 4 January 2027");
    expect(whenOf(next, NOW, "ar").days).toBe("2–4 يناير 2027");
  });

  it("reads the event's own zone, not the visitor's", () => {
    const late = runs("2026-12-24T22:00:00Z", "2026-12-25T00:00:00Z", "Asia/Dubai");
    expect(whenOf(late, NOW, "en")).toEqual({
      days: "Friday 25 December",
      hours: "02:00 – 04:00 (Dubai time)",
    });
  });
});
