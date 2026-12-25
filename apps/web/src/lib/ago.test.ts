import { describe, expect, it } from "vitest";
import { agoText, minutesSince } from "#src/lib/ago.ts";

describe("how long ago", () => {
  it("reads in the language with Western digits and the language's own plural", () => {
    expect(agoText(12, "en")).toBe("12 minutes ago");
    expect(agoText(1, "en")).toBe("1 minute ago");
    expect(agoText(125, "en")).toBe("2 hours ago");
    expect(agoText(3 * 1440, "en")).toBe("3 days ago");
    expect(agoText(12, "ar")).toBe("قبل 12 دقيقة");
    expect(agoText(5, "ar")).toBe("قبل 5 دقائق");
    expect(agoText(12, "ar")).toMatch(/^[^٠-٩]*$/);
  });

  it("says now under a minute", () => {
    expect(agoText(0, "en")).toBe("now");
    expect(agoText(0, "ar")).toBe("الآن");
  });

  it("counts whole minutes, and none for a moment the browser's clock has not reached", () => {
    const now = Date.parse("2026-12-24T10:05:59Z");
    expect(minutesSince("2026-12-24T10:00:00Z", now)).toBe(5);
    expect(minutesSince("2026-12-24T10:06:30Z", now)).toBe(0);
  });
});
