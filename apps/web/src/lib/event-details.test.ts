import { formatNumber, MESSAGES, VENUE_RADIUS } from "@questify/shared";
import { describe, expect, it } from "vitest";
import {
  asksPlace,
  detailsOf,
  joinsWith,
  movedAlong,
  openTo,
  openedTo,
  pinInWork,
  pinTypedAt,
  pinnedBy,
  problemsOf,
  sentOf,
  type Details,
} from "#src/lib/event-details.ts";
import { draftOf, editBodyOf, type EventView } from "#src/lib/events.ts";

const DRAFT = {
  id: "e1",
  name: { ar: "ليلة الفوانيس", en: null },
  kind: "physical",
  venue: { ar: "حي الطريف", en: null },
  venuePin: { lat: 24.73, lng: 46.57 },
  venueRadiusM: 1000,
  cityId: "riyadh",
  interests: ["art"],
  access: "public",
  joinMethods: ["code", "public_list"],
  timezone: "Asia/Riyadh",
  dayStartHour: 4,
  startsAt: "2030-11-01T13:00:00.000Z",
  endsAt: "2030-11-01T19:00:00.000Z",
  statusNow: "draft",
} as unknown as EventView;
const LIVE = { ...DRAFT, statusNow: "live" } as EventView;
const ENDED = { ...DRAFT, statusNow: "ended" } as EventView;

const typed = {
  ...detailsOf(DRAFT),
  nameAr: "ليلة أخرى",
  timezone: "Asia/Dubai",
  dayStartHour: 6,
  cityId: "jeddah",
  startsAt: "2030-11-02T16:00",
  endsAt: "2030-11-02T23:00",
};

describe("what the form holds", () => {
  it("is the event on its own clock, and for how long it runs", () => {
    expect(detailsOf(DRAFT)).toMatchObject({
      startsAt: "2030-11-01T16:00",
      endsAt: "2030-11-01T22:00",
      lengthMs: 6 * 3_600_000,
    });
  });
});

describe("what a save may hold", () => {
  it("is everything before the event starts", () => {
    expect(openTo(typed, DRAFT)).toEqual(typed);
  });

  it("keeps the start, the zone, the day's first hour and the city once it runs", () => {
    expect(openTo(typed, LIVE)).toMatchObject({
      nameAr: "ليلة أخرى",
      timezone: "Asia/Riyadh",
      dayStartHour: 4,
      cityId: "riyadh",
      startsAt: "2030-11-01T16:00",
      endsAt: "2030-11-02T23:00",
    });
  });

  it("keeps the end too once it is over", () => {
    expect(openTo(typed, ENDED).endsAt).toBe("2030-11-01T22:00");
  });
});

describe("the form over an event that has moved on meanwhile", () => {
  const now = {
    ...DRAFT,
    name: { ar: "ليلة الفوانيس", en: "Lantern Night" },
    venue: { ar: "البجيري", en: null },
    venuePin: { lat: 24.74, lng: 46.58 },
    interests: ["art", "music"],
    endsAt: "2030-11-01T20:00:00.000Z",
  } as EventView;
  const over = (patch: Partial<Details>) =>
    movedAlong({ ...detailsOf(DRAFT), ...patch }, DRAFT, now);

  it("keeps what was typed, and sends nothing of a colleague's change back", () => {
    const form = over({ nameAr: "ليلة أخرى" });
    expect(form).toEqual({ ...detailsOf(now), nameAr: "ليلة أخرى" });
    expect(editBodyOf(form, draftOf(now))).toEqual({
      name: { ar: "ليلة أخرى", en: "Lantern Night" },
    });
    expect(over({})).toEqual(detailsOf(now));
  });

  it("keeps a new start with its end, and for how long the event runs then", () => {
    const times = { startsAt: "2030-11-02T16:00", endsAt: "2030-11-02T22:00" };
    expect(over(times)).toMatchObject({ ...times, lengthMs: 6 * 3_600_000 });
    expect(over({ endsAt: "2030-11-01T18:00", lengthMs: 2 * 3_600_000 }).lengthMs).toBe(
      2 * 3_600_000,
    );
  });

  it("never makes one pin of two", () => {
    expect(over({ venueLat: "24.75" })).toMatchObject({ venueLat: "24.75", venueLng: "46.57" });
    const linked = pinnedBy("24.7136, 46.6753", detailsOf(DRAFT));
    const form = over(linked);
    expect(form).toMatchObject({ ...linked, beforeLink: { venueLat: "24.74", venueLng: "46.58" } });
    expect({ ...form, ...pinnedBy("", form) }).toEqual(detailsOf(now));
  });

  it("takes a choice of several that was put back for no change", () => {
    const before = { ...DRAFT, interests: ["art", "sport"] } as EventView;
    const form = { ...detailsOf(before), interests: ["sport", "art"] };
    expect(movedAlong(form, before, now).interests).toEqual(["art", "music"]);
  });
});

describe("where the event is", () => {
  const nowhere = {
    ...DRAFT,
    kind: "virtual",
    venue: { ar: null, en: null },
    venuePin: null,
  } as EventView;

  it("is asked for an event people go to, and for an online one that was saved with a place", () => {
    expect(asksPlace({ kind: "workplace" }, nowhere)).toBe(true);
    expect(asksPlace({ kind: "virtual" }, DRAFT)).toBe(true);
    expect(asksPlace({ kind: "virtual" }, nowhere)).toBe(false);
  });

  it("drops a place that was typed before the event went online", () => {
    const before = { ...detailsOf(nowhere), venueAr: "حي الطريف", venueLat: "24" };
    expect(openTo({ ...before, kind: "virtual" }, nowhere)).toMatchObject({
      venueAr: "",
      venueLat: "",
    });
    expect(openTo({ ...before, kind: "physical" }, nowhere).venueAr).toBe("حي الطريف");
  });
});

/** The form once that was typed into a field of its pin. */
const typedInto = (details: Details, at: Parameters<typeof pinTypedAt>[0], text: string) => ({
  ...details,
  ...pinTypedAt(at, text, details),
});

describe("the pin from a map link", () => {
  const link = "https://www.google.com/maps?q=24.7136,46.6753";
  const short = "https://maps.app.goo.gl/x7Kf2abC9";

  const saved = detailsOf(DRAFT);

  it("fills both numbers, and leaves them as they are while the link holds none", () => {
    expect(typedInto(saved, "venueLink", link)).toMatchObject({
      venueLink: link,
      venueLat: "24.7136",
      venueLng: "46.6753",
    });
    expect(typedInto(saved, "venueLink", short)).toEqual({ ...saved, venueLink: short });
    expect(typedInto(saved, "venueLink", "")).toEqual(saved);
  });

  it("is as it was before once the link is taken out, letter by letter too", () => {
    let details = typedInto(saved, "venueLink", "24.7136, 46.6753");
    for (const left of ["24.7136, 46.6", "24.7136, 4", "24.7136, ", "24.7", ""]) {
      details = typedInto(details, "venueLink", left);
    }
    expect(details).toEqual(saved);
    expect(typedInto(typedInto(saved, "venueLink", link), "venueLink", "")).toEqual(saved);
  });

  it("keeps a number that was put right by hand after the link", () => {
    const right = typedInto(typedInto(saved, "venueLink", link), "venueLat", "24.72");
    expect(typedInto(right, "venueLink", "")).toMatchObject({
      venueLat: "24.72",
      venueLng: "46.6753",
    });
  });

  it("is asked for again when the link holds no place", () => {
    expect(wrong({ venueLink: link })).toEqual({});
    expect(wrong({ venueLink: short })).toEqual({ venueLink: "studio.details.noPlace" });
  });

  it("goes with the place once the event is online", () => {
    const online = { ...DRAFT, kind: "virtual", venue: {}, venuePin: null } as unknown as EventView;
    expect(wrong({ venueLink: short }, online)).toEqual({});
  });
});

describe("the pin as it is typed", () => {
  it("takes a link, and numbers in the digits of either keyboard", () => {
    const saved = detailsOf(DRAFT);
    expect(pinTypedAt("venueLink", "24.7136, 46.6753", saved)).toMatchObject({
      venueLink: "24.7136, 46.6753",
      venueLat: "24.7136",
      venueLng: "46.6753",
    });
    expect(pinTypedAt("venueLat", "٢٤٫٧١٣٦", saved)).toMatchObject({ venueLat: "24.7136" });
    expect(pinTypedAt("venueLng", "-3.5", saved)).toMatchObject({ venueLng: "-3.5" });
    expect(pinTypedAt("venueRadius", "1,500", saved)).toEqual({ venueRadius: "1500" });
    expect(pinTypedAt("venueRadius", "١٬٥٠٠", saved)).toEqual({ venueRadius: "1500" });
  });

  it("stays in sight while it is not saved or has to be put right", () => {
    const saved = detailsOf(DRAFT);
    expect(pinInWork(saved, DRAFT, {})).toBe(false);
    expect(
      pinInWork({ ...saved, nameAr: "ليلة أخرى" }, DRAFT, { name: "studio.pair.neither" }),
    ).toBe(false);
    expect(pinInWork({ ...saved, venueRadius: "800" }, DRAFT, {})).toBe(true);
    expect(pinInWork({ ...saved, venueLink: "https://maps.app.goo.gl/x" }, DRAFT, {})).toBe(true);
    expect(pinInWork(saved, DRAFT, { venueRadius: "studio.details.radius" })).toBe(true);
  });
});

const wrong = (patch: object, event = DRAFT) =>
  problemsOf({ ...detailsOf(event), ...patch }, event);

describe("what has to be put right", () => {
  it("is nothing for an event as it was saved", () => {
    expect([DRAFT, LIVE, ENDED].map((event) => wrong({}, event))).toEqual([{}, {}, {}]);
  });

  it("names each field that is wrong", () => {
    expect(
      wrong({
        nameAr: " ",
        endsAt: "2030-11-01T10:00",
        venueLat: "91",
        venueLng: "",
        venueRadius: "50",
        joinMethods: [],
      }),
    ).toEqual({
      name: "studio.pair.neither",
      endsAt: "events.invalid.endsAt",
      venueLat: "studio.details.lat",
      venueLng: "studio.details.lng",
      venueRadius: "studio.details.radius",
      joinMethods: "studio.details.oneWay",
    });
  });

  it("does not ask for a pin, nor how far around none is the venue", () => {
    const none = { venueLat: "", venueLng: "" };
    expect(wrong(none)).toEqual({});
    expect(wrong({ ...none, venueRadius: "" })).toEqual({});
    expect(wrong({ venueRadius: "" })).toEqual({ venueRadius: "studio.details.radius" });
    const sent = (radius: string) =>
      sentOf({ ...detailsOf(DRAFT), ...none, venueRadius: radius }, DRAFT);
    expect(editBodyOf(sent(""), draftOf(DRAFT))).toEqual({ venuePin: null });
    expect(sent("800").venueRadius).toBe("800");
  });

  it("lets a running event end later and never earlier", () => {
    expect(wrong({ endsAt: "2030-11-02T01:00" }, LIVE)).toEqual({});
    expect(wrong({ endsAt: "2030-11-01T21:00" }, LIVE)).toEqual({ endsAt: "events.liveHint" });
  });

  it("does not look at a place nobody is asked for", () => {
    const online = { ...DRAFT, kind: "virtual", venue: {}, venuePin: null } as unknown as EventView;
    expect(wrong({ venueRadius: "" }, online)).toEqual({});
  });

  it("says the radius the server takes", () => {
    const { ar, en } = MESSAGES["studio.details.radius"];
    for (const says of [ar, en]) {
      expect(says).toContain(formatNumber(VENUE_RADIUS.min, "en"));
      expect(says).toContain(formatNumber(VENUE_RADIUS.max, "en"));
    }
  });
});

describe("who can join", () => {
  it("adds a way and takes one away", () => {
    expect(joinsWith(["code"], "link", true)).toEqual(["code", "link"]);
    expect(joinsWith(["code", "link"], "code", false)).toEqual(["link"]);
  });

  it("takes an event off the public list when not everyone can find it any more", () => {
    expect(openedTo("private", ["code", "public_list"])).toEqual({
      access: "private",
      joinMethods: ["code"],
    });
    expect(openedTo("public", ["code", "public_list"]).joinMethods).toEqual([
      "code",
      "public_list",
    ]);
  });
});
