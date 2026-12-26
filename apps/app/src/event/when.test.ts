import { describe, expect, it } from "vitest";
import { dateText, daysText, startText, whenText } from "#src/event/when.ts";

const RIYADH = "Asia/Riyadh";
// Thursday 24 December 2026, 20:00 in Riyadh.
const NOW = Date.parse("2026-12-24T17:00:00Z");
const say = (instant: string, language: "en" | "ar" = "en") =>
  whenText(instant, NOW, RIYADH, language);

describe("whenText", () => {
  it("says the clock alone on the same day of the event's zone", () => {
    expect(say("2026-12-24T18:30:00Z")).toBe("21:30");
    expect(say("2026-12-24T18:30:00Z", "ar")).toBe("21:30");
    // Still Thursday in London, already Friday in Riyadh.
    expect(say("2026-12-24T21:15:00Z")).toBe("Fri 00:15");
  });

  it("adds the weekday in the days around", () => {
    expect(say("2026-12-26T13:00:00Z")).toBe("Sat 16:00");
    expect(say("2026-12-26T13:00:00Z", "ar")).toBe("السبت 16:00");
    expect(say("2026-12-23T13:00:00Z")).toBe("Wed 16:00");
  });

  it("adds the date further away, where a weekday would name two days", () => {
    expect(say("2026-12-31T13:00:00Z")).toMatch(/^Thu,? 31 Dec, 16:00$/);
    expect(say("2026-12-31T13:00:00Z", "ar")).toBe("الخميس، 31 ديسمبر، 16:00");
  });
});

describe("startText", () => {
  it("always names the date, also today", () => {
    expect(startText("2026-12-24T18:30:00Z", RIYADH, "en")).toMatch(/^Thu,? 24 Dec, 21:30$/);
    expect(startText("2026-12-24T21:15:00Z", RIYADH, "ar")).toBe("الجمعة، 25 ديسمبر، 00:15");
  });
});

describe("dateText", () => {
  it("names the day of the month and the time of what is over", () => {
    // Still the 24th in London.
    expect(dateText("2026-12-24T21:15:00Z", RIYADH, "en")).toBe("25\u00a0Dec\u00a0· 00:15");
  });

  it("can break before the time and nowhere else, so large letters never cut a time in two", () => {
    expect(dateText("2026-12-24T10:28:00Z", RIYADH, "en").split(" ")).toEqual([
      "24\u00a0Dec\u00a0·",
      "13:28",
    ]);
    expect(dateText("2026-12-24T10:28:00Z", RIYADH, "ar").split(" ")).toEqual([
      "24\u00a0ديسمبر\u00a0·",
      "13:28",
    ]);
  });
});

const days = (startsAt: string | null, endsAt: string | null, language: "en" | "ar" = "en") =>
  daysText({ startsAt, endsAt, timezone: RIYADH }, language);

describe("daysText", () => {
  it("names the first and the last day in the event's zone", () => {
    // 22:00 on the 23rd in London is already the 24th in Riyadh.
    expect(days("2026-12-23T22:00:00Z", "2026-12-26T17:00:00Z")).toMatch(
      /^Thu,? 24 Dec – Sat,? 26 Dec$/,
    );
    expect(days("2026-12-24T07:00:00Z", "2026-12-26T17:00:00Z", "ar")).toBe(
      "الخميس، 24 ديسمبر – السبت، 26 ديسمبر",
    );
  });

  it("names one day once, and nothing without dates", () => {
    expect(days("2026-12-24T07:00:00Z", "2026-12-24T17:00:00Z")).toMatch(/^Thu,? 24 Dec$/);
    expect(days("2026-12-24T07:00:00Z", null)).toMatch(/^Thu,? 24 Dec$/);
    expect(days(null, null)).toBe("");
  });
});
