import { describe, expect, it } from "vitest";
import { papersOf, whenLines } from "#src/places/notices.ts";

describe("the papers on the event's board", () => {
  it("puts lines that follow each other on one paper, in the organizer's order", () => {
    expect(papersOf(["about", "venue", "when", "schedule", "faq", "contacts", "rules"])).toEqual([
      ["about"],
      ["venue", "when", "schedule"],
      ["faq"],
      ["contacts"],
      ["rules"],
    ]);
  });

  it("gives a line between two texts a paper of its own", () => {
    expect(papersOf(["rules", "about", "when", "faq"])).toEqual([
      ["rules"],
      ["about"],
      ["when"],
      ["faq"],
    ]);
  });

  it("has nothing for an event without a word", () => {
    expect(papersOf([])).toEqual([]);
  });
});

describe("when an event runs", () => {
  const timezone = "Asia/Riyadh";

  it("names both days of an event of several", () => {
    const days = { startsAt: "2026-12-23T13:00:00Z", endsAt: "2026-12-29T20:30:00Z", timezone };
    expect(whenLines(days, "en")).toEqual({ start: "Wed 23 Dec, 16:00", end: "Tue 29 Dec, 23:30" });
  });

  it("says only the hour of an end on the same day of the event's own zone", () => {
    // 21:30 UTC is after midnight in Riyadh, so this one ends the next day there.
    const evening = { startsAt: "2026-12-25T15:00:00Z", timezone };
    expect(whenLines({ ...evening, endsAt: "2026-12-25T20:00:00Z" }, "en").end).toBe("23:00");
    expect(whenLines({ ...evening, endsAt: "2026-12-25T21:30:00Z" }, "en").end).toBe(
      "Sat 26 Dec, 00:30",
    );
  });

  it("leaves out what the organizer has not said", () => {
    expect(whenLines({ startsAt: null, endsAt: null, timezone }, "ar")).toEqual({
      start: null,
      end: null,
    });
    const open = { startsAt: "2026-12-25T15:00:00Z", endsAt: null, timezone };
    expect(whenLines(open, "en")).toEqual({ start: "Fri 25 Dec, 18:00", end: null });
    expect(whenLines({ startsAt: null, endsAt: "2026-12-25T20:00:00Z", timezone }, "en")).toEqual({
      start: null,
      end: "Fri 25 Dec, 23:00",
    });
  });
});
