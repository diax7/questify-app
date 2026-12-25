import { describe, expect, it } from "vitest";
import { clockIn, dateAndTime, dateIn, dateTime, dayTime, shortTime } from "#src/lib/clock.ts";

const RIYADH = "Asia/Riyadh";
const NOW = Date.parse("2030-11-07T18:00:00Z");
const said = (iso: string, language: "ar" | "en" = "en") =>
  shortTime(new Date(iso), NOW, RIYADH, language);
const begins = (iso: string, language: "ar" | "en" = "en") =>
  dayTime(new Date(iso), NOW, RIYADH, language);

describe("a time beside a name", () => {
  it("is the time of day in the event's zone, on 24 hours", () => {
    expect(clockIn(new Date("2030-11-07T21:57:00Z"), RIYADH)).toBe("00:57");
  });

  it("goes without its day while that is less than a day ahead, also past midnight", () => {
    expect(said("2030-11-07T21:57:00Z")).toBe("00:57");
    expect(said("2030-11-08T17:59:00Z")).toBe("20:59");
  });

  it("looking back, goes without its day only for today", () => {
    expect(said("2030-11-06T21:00:00Z")).toBe("00:00");
    expect(said("2030-11-06T20:59:00Z")).toBe("Wed 23:59");
    expect(said("2030-11-06T20:59:00Z", "ar")).toBe("الأربعاء 23:59");
  });

  it("names the day once it is a day or more away", () => {
    expect(said("2030-11-08T18:00:00Z")).toBe("Fri 21:00");
    expect(said("2030-11-08T18:00:00Z", "ar")).toBe("الجمعة 21:00");
  });

  it("gives the date where the day's name could be next week's", () => {
    expect(said("2030-11-14T18:00:00Z")).toBe("14 Nov 21:00");
    expect(said("2030-11-14T18:00:00Z", "ar")).toBe("14 نوفمبر 21:00");
    expect(said("2030-10-31T18:00:00Z")).toBe("31 Oct 21:00");
  });
});

describe("a time something begins", () => {
  it("goes without its day only for today, so noon tomorrow is not read as the noon that is over", () => {
    expect(begins("2030-11-07T20:00:00Z")).toBe("23:00");
    expect(begins("2030-11-08T09:00:00Z")).toBe("Fri 12:00");
    expect(begins("2030-11-08T09:00:00Z", "ar")).toBe("الجمعة 12:00");
    expect(begins("2030-11-07T21:57:00Z")).toBe("Fri 00:57");
  });
});

describe("a moment that names its row", () => {
  it("is its day, its date and its time in the event's zone", () => {
    const at = new Date("2030-11-08T20:00:00Z");
    expect(dateTime(at, RIYADH, "en")).toMatch(/^Fri,? 8 Nov 23:00$/);
    expect(dateTime(at, RIYADH, "ar")).toBe("الجمعة، 8 نوفمبر 23:00");
    expect(dateIn(at, RIYADH, "en")).toBe("8 Nov");
    expect(dateIn(at, RIYADH, "ar")).toBe("8 نوفمبر");
  });

  it("has its time after a dot in a column of moments", () => {
    const at = new Date("2030-11-07T21:57:00Z");
    expect(dateAndTime(at, RIYADH, "en")).toBe("8 Nov · 00:57");
    expect(dateAndTime(at, RIYADH, "ar")).toBe("8 نوفمبر · 00:57");
  });
});
