import type { Language } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { localWords } from "#src/lib/local-words.ts";

/** Both parts, as they stand beside each other. */
const read = (value: string, language: Language): string | undefined => {
  const words = localWords(value, language);
  return words === undefined ? undefined : `${words.weekday}${words.date}`;
};

describe("localWords", () => {
  it("says a day and a time in the page's language, with Western digits", () => {
    expect(read("2026-12-25T23:30", "en")).toBe("Fri, 25 Dec 2026 · 23:30");
    expect(read("2026-12-25T23:30", "ar")).toBe("الجمعة، 25 ديسمبر 2026 · 23:30");
  });

  it("keeps the weekday apart, so that a narrow field can leave it out", () => {
    expect(localWords("2026-12-25T23:30", "en")).toEqual({
      weekday: "Fri, ",
      date: "25 Dec 2026 · 23:30",
    });
  });

  it("says a day alone", () => {
    expect(read("2026-10-04", "en")).toBe("Sun, 4 Oct 2026");
    expect(read("2026-10-04", "ar")).toBe("الأحد، 4 أكتوبر 2026");
  });

  it("leaves out the seconds a browser adds, and never moves the day", () => {
    expect(read("2026-01-01T00:00:00.000", "en")).toBe("Thu, 1 Jan 2026 · 00:00");
    expect(read("2026-12-31T23:59", "ar")).toBe("الخميس، 31 ديسمبر 2026 · 23:59");
  });

  it("has no words for a year typed with two digits, which would look right in them", () => {
    expect(read("0026-12-25T18:00", "en")).toBeUndefined();
    expect(read("0026-12-25", "ar")).toBeUndefined();
  });

  it("has no words for a field that is empty or holds a day that does not exist", () => {
    expect(read("", "en")).toBeUndefined();
    expect(read("2026-12", "en")).toBeUndefined();
    expect(read("2026-13-41T10:00", "ar")).toBeUndefined();
    expect(read("122026-12-25T23:30", "en")).toBeUndefined();
  });
});
