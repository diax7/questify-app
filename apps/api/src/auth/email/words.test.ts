import { describe, expect, it } from "vitest";
import { minutesAr, riyadhTime } from "#src/auth/email/words";

describe("minutesAr", () => {
  it.each([
    [1, "دقيقة واحدة"],
    [2, "دقيقتين"],
    [3, "3 دقائق"],
    [10, "10 دقائق"],
    [11, "11 دقيقة"],
    [60, "60 دقيقة"],
  ])("writes %i the way Arabic counts", (count, words) => {
    expect(minutesAr(count)).toBe(words);
  });
});

describe("riyadhTime", () => {
  it("writes one moment in Riyadh for each language: Gregorian, a 24-hour clock, Western digits", () => {
    const at = new Date("2026-12-31T21:05:00Z");
    expect(riyadhTime(at, "ar")).toBe("1 يناير 2027، 00:05");
    expect(riyadhTime(at, "en")).toBe("1 Jan 2027, 00:05");
  });
});
