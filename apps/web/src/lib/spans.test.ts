import { describe, expect, it } from "vitest";
import { daysText, spanText, untilFacts, whenFacts } from "#src/lib/spans.ts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe("a length of time", () => {
  it.each([
    [3 * HOUR + 12 * MINUTE, "3 hr 12 min", "3 ساعات و12 دقيقة"],
    [HOUR, "1 hr", "ساعة"],
    [2 * HOUR + 2 * MINUTE, "2 hr 2 min", "ساعتين ودقيقتين"],
    [23 * HOUR + MINUTE, "23 hr 1 min", "23 ساعة ودقيقة"],
    [12 * MINUTE, "12 min", "12 دقيقة"],
    [5 * MINUTE, "5 min", "5 دقائق"],
    [DAY + 3 * HOUR, "1 day 3 hr", "يوم و3 ساعات"],
    [2 * DAY + 5 * HOUR, "2 days 5 hr", "يومين و5 ساعات"],
    [3 * DAY + 10 * MINUTE, "3 days", "3 أيام"],
    [12 * DAY + HOUR, "12 days 1 hr", "12 يومًا وساعة"],
  ])("%i ms", (ms, en, ar) => {
    expect(spanText(ms, "en")).toBe(en);
    expect(spanText(ms, "ar")).toBe(ar);
  });

  it("is never less than a minute, so an event about to end does not say zero", () => {
    expect(spanText(5000, "en")).toBe("1 min");
    expect(spanText(-5000, "en")).toBe("1 min");
  });

  it("rolls 59 and a half minutes over to an hour", () => {
    expect(spanText(59.6 * MINUTE, "en")).toBe("1 hr");
  });
});

const FAIR = {
  startsAt: "2026-12-24T13:00:00Z",
  endsAt: "2026-12-26T22:30:00Z",
  timezone: "Asia/Riyadh",
} as const;

describe("the days of an event", () => {
  it("are told by the clock of its own zone", () => {
    // Compared as they are: a narrow space here would make the browser draw the whole page again.
    expect(daysText(FAIR, "en")).toBe("24 – 27 Dec 2026");
    expect(daysText(FAIR, "ar")).toBe("24–27 ديسمبر 2026");
    expect(daysText({ ...FAIR, timezone: "UTC" }, "en")).toBe("24 – 26 Dec 2026");
  });

  it("are one day for an event that ends on the day it starts", () => {
    const evening = { ...FAIR, endsAt: "2026-12-24T19:00:00Z" };
    expect(daysText(evening, "en")).toBe("24 Dec 2026");
  });
});

const at = (iso: string) => Date.parse(iso);

describe("the facts under an event's name", () => {
  it("count down to the start, then to the end", () => {
    const before = whenFacts({ ...FAIR, statusNow: "scheduled" }, at("2026-12-24T10:00:00Z"), "en");
    expect(before[0]).toBe("Starts in 3 hr");
    const live = whenFacts({ ...FAIR, statusNow: "live" }, at("2026-12-26T21:30:00Z"), "ar");
    expect(live[0]).toBe("تنتهي بعد ساعة");
    expect(live[1]).toContain("16:00");
  });

  it("are the times alone while the time is not known, and for a draft whose dates have passed", () => {
    expect(whenFacts({ ...FAIR, statusNow: "live" }, null, "en")).toHaveLength(1);
    const past = whenFacts({ ...FAIR, statusNow: "draft" }, at("2027-01-05T10:00:00Z"), "en");
    expect(past).toHaveLength(1);
    expect(past[0]).toContain("16:00");
  });

  it("are, in the small head of an event that runs, how long it still runs and until when", () => {
    const live = { ...FAIR, statusNow: "live" } as const;
    const early = at("2026-12-24T14:00:00Z");
    expect(untilFacts(live, early, "en")).toEqual(["Ends in 2 days 8 hr", "Sun 27 Dec 01:30"]);
    expect(untilFacts(live, early, "ar")).toEqual([
      "تنتهي بعد يومين و8 ساعات",
      "الأحد، 27 ديسمبر 01:30",
    ]);
    // On the last day English keeps the date; Arabic, whose words are long, leaves it out so the line stays one line.
    const late = at("2026-12-25T22:56:00Z");
    expect(untilFacts(live, late, "en")).toEqual(["Ends in 23 hr 34 min", "Sun 27 Dec 01:30"]);
    expect(untilFacts(live, late, "ar")).toEqual(["تنتهي بعد 23 ساعة و34 دقيقة", "الأحد 01:30"]);
    // Until the page knows the time, only the end itself.
    expect(untilFacts(live, null, "ar")).toEqual(["الأحد، 27 ديسمبر 01:30"]);
  });

  it("are only its days once it is over", () => {
    const over = whenFacts({ ...FAIR, statusNow: "ended" }, at("2027-01-05T10:00:00Z"), "en");
    expect(over).toEqual(["24 – 27 Dec 2026"]);
  });
});
