import { describe, expect, it } from "vitest";
import { BLANK_DRAFT, type EventView } from "#src/lib/events.ts";
import {
  copyOf,
  coverOf,
  createCallOf,
  freshBasics,
  isTyped,
  problemsOf,
  startName,
  startOf,
  writtenIn,
} from "#src/lib/new-event.ts";

/** 23:30 in Riyadh, where tomorrow is still the 25th, and 20:30 in UTC. */
const LATE = Date.parse("2026-12-24T20:30:00Z");
/** 01:30 on the 25th in Riyadh, while it is still the 24th in UTC. */
const PAST_MIDNIGHT = Date.parse("2026-12-24T22:30:00Z");

const source = {
  id: "e1",
  name: { ar: "ليلة الفوانيس", en: "Lantern night" },
  venue: { ar: null, en: "Waterfront" },
  kind: "physical",
  timezone: "Asia/Dubai",
  startsAt: "2026-11-05T14:00:00Z",
  endsAt: "2026-11-06T19:30:00Z",
} as EventView;
const COPY = { kind: "copy", event: source } as const;
const BLANK = { kind: "blank" } as const;

describe("what the form starts with", () => {
  it("is tomorrow from 16:00 to 22:00 by the clock of the event's zone, in person", () => {
    expect(freshBasics(BLANK, LATE)).toMatchObject({
      startsAt: "2026-12-25T16:00",
      endsAt: "2026-12-25T22:00",
      timezone: "Asia/Riyadh",
      kind: "physical",
      nameAr: "",
      nameEn: "",
    });
    expect(freshBasics(BLANK, PAST_MIDNIGHT).startsAt).toBe("2026-12-26T16:00");
  });

  it("is the hours and the length of the event it copies, with its name marked as a copy", () => {
    expect(freshBasics(COPY, LATE)).toEqual({
      nameAr: "ليلة الفوانيس (نسخة)",
      nameEn: "Lantern night (copy)",
      kind: "physical",
      venueAr: "",
      venueEn: "Waterfront",
      timezone: "Asia/Dubai",
      startsAt: "2026-12-26T18:00",
      endsAt: "2026-12-27T23:30",
      lengthMs: 29.5 * 3_600_000,
    });
  });

  it("leaves a name the source does not have empty", () => {
    const arabicOnly = { ...source, name: { ar: "ليلة", en: null } };
    expect(freshBasics({ kind: "copy", event: arabicOnly }, LATE).nameEn).toBe("");
  });
});

describe("what was typed", () => {
  const first = freshBasics(BLANK, LATE);

  it("is anything the form did not open with", () => {
    expect(isTyped({ ...first }, first)).toBe(false);
    expect(isTyped({ ...first, nameEn: "Najd Meetup" }, first)).toBe(true);
    expect(isTyped({ ...first, kind: "virtual" }, first)).toBe(true);
    expect(isTyped({ ...first, endsAt: "2026-12-25T23:00" }, first)).toBe(true);
  });

  it("is kept apart for each start, and an event to copy is the same start however often it is read", () => {
    const other = { kind: "copy", event: { ...source, id: "e2" } } as const;
    const starts = [BLANK, startOf("festival"), startOf("campus"), COPY, other];
    expect(new Set(starts.map(startName)).size).toBe(starts.length);
    const renamed = { ...source, name: { ar: null, en: "Souk night" } };
    expect(startName({ kind: "copy", event: renamed })).toBe(startName(COPY));
  });

  it("shows the fields of the other language again when one of them has something", () => {
    expect(writtenIn(first, "ar", BLANK)).toBe(false);
    expect(writtenIn({ ...first, nameAr: "ملتقى نجد" }, "ar", BLANK)).toBe(true);
    expect(writtenIn({ ...first, venueAr: "القاعة" }, "ar", BLANK)).toBe(true);
    expect(writtenIn({ ...first, venueAr: "القاعة" }, "en", BLANK)).toBe(false);
  });

  it("does not count the place of a copy, which is not asked for", () => {
    expect(writtenIn({ ...freshBasics(COPY, LATE), nameEn: "" }, "en", COPY)).toBe(false);
    expect(writtenIn(freshBasics(COPY, LATE), "en", COPY)).toBe(true);
  });
});

describe("what has to be put right", () => {
  const good = { ...freshBasics(BLANK, LATE), nameEn: "Lantern night" };

  it("is nothing for a name in either language and an end after the start", () => {
    expect(problemsOf(good)).toEqual({});
    expect(problemsOf({ ...good, nameEn: "", nameAr: "ليلة" })).toEqual({});
  });

  it("is the name first", () => {
    expect(problemsOf({ ...good, nameEn: "  " })).toEqual({ name: "studio.new.nameNeeded" });
  });

  it("names a missing start and an end that is missing or not after it", () => {
    expect(problemsOf({ ...good, startsAt: "" })).toEqual({ startsAt: "events.invalid.startsAt" });
    expect(problemsOf({ ...good, endsAt: "" })).toEqual({ endsAt: "events.invalid.endsAt" });
    expect(problemsOf({ ...good, endsAt: good.startsAt })).toEqual({
      endsAt: "events.invalid.endsAt",
    });
  });
});

describe("the call that makes the event", () => {
  const basics = { ...freshBasics(BLANK, LATE), nameEn: "Lantern night", venueEn: "Waterfront" };

  it("sends what was typed and leaves the rest as a new event has it", () => {
    const { path, body } = createCallOf("/events", BLANK, basics);
    expect(path).toBe("/events");
    expect(body).toMatchObject({
      name: { ar: "", en: "Lantern night" },
      kind: "physical",
      venue: { ar: "", en: "Waterfront" },
      timezone: "Asia/Riyadh",
      startsAt: "2026-12-25T16:00",
      endsAt: "2026-12-25T22:00",
      access: BLANK_DRAFT.access,
      joinMethods: BLANK_DRAFT.joinMethods,
    });
    expect(body).not.toHaveProperty("template");
    expect(body).not.toHaveProperty("lengthMs");
  });

  it("names the template", () => {
    const call = createCallOf("/events", { kind: "template", key: "campus" }, basics);
    expect(call.body["template"]).toBe("campus");
  });

  it("sends no place for an online event", () => {
    const { body } = createCallOf("/events", BLANK, { ...basics, kind: "virtual" });
    expect(body["venue"]).toEqual({ ar: "", en: "" });
  });

  it("copies with a name and times only", () => {
    expect(createCallOf("/events", COPY, freshBasics(COPY, LATE))).toEqual({
      path: "/events/e1/duplicate",
      body: {
        name: { ar: "ليلة الفوانيس (نسخة)", en: "Lantern night (copy)" },
        startsAt: "2026-12-26T18:00",
        endsAt: "2026-12-27T23:30",
      },
    });
  });
});

describe("what the address says the event starts from", () => {
  it("is the template it names, or nothing", () => {
    expect(startOf(null)).toEqual({ kind: "blank" });
    expect(startOf("campus")).toEqual({ kind: "template", key: "campus" });
  });

  it("is an event of this organizer, and no other", () => {
    expect(copyOf("e1", [source])).toEqual(COPY);
    expect(copyOf("e2", [source])).toBeUndefined();
    expect(copyOf(null, [source])).toBeUndefined();
  });
});

describe("the covers", () => {
  it("are one per template, and the mountain for one this version does not know", () => {
    const covers = ["conference", "festival", "campus", "corporate"].map(coverOf);
    expect(new Set(covers).size).toBe(4);
    expect(coverOf("souk")).toBe("cover-mountain");
  });
});
