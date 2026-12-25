import { formatNumber, MESSAGES, VENUE_RADIUS } from "@questify/shared";
import { describe, expect, it } from "vitest";
import {
  asksPlace,
  detailsOf,
  joinsWith,
  openTo,
  openedTo,
  pinInWork,
  pinTypedAt,
  pinnedBy,
  problemsOf,
} from "#src/lib/event-details.ts";
import type { EventView } from "#src/lib/events.ts";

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

describe("the pin from a map link", () => {
  const link = "https://www.google.com/maps?q=24.7136,46.6753";
  const short = "https://maps.app.goo.gl/x7Kf2abC9";

  it("fills both numbers, and leaves them as they are while the link holds none", () => {
    expect(pinnedBy(link)).toEqual({ venueLink: link, venueLat: "24.7136", venueLng: "46.6753" });
    expect(pinnedBy(short)).toEqual({ venueLink: short });
    expect(pinnedBy("")).toEqual({ venueLink: "" });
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
    expect(pinTypedAt("venueLink", "24.7136, 46.6753")).toEqual({
      venueLink: "24.7136, 46.6753",
      venueLat: "24.7136",
      venueLng: "46.6753",
    });
    expect(pinTypedAt("venueLat", "٢٤٫٧١٣٦")).toEqual({ venueLat: "24.7136" });
    expect(pinTypedAt("venueLng", "-3.5")).toEqual({ venueLng: "-3.5" });
    expect(pinTypedAt("venueRadius", "1,500")).toEqual({ venueRadius: "1500" });
    expect(pinTypedAt("venueRadius", "١٬٥٠٠")).toEqual({ venueRadius: "1500" });
  });

  it("stays in sight while it is not saved or has to be put right", () => {
    const saved = detailsOf(DRAFT);
    expect(pinInWork(saved, DRAFT, {})).toBe(false);
    expect(
      pinInWork({ ...saved, nameAr: "ليلة أخرى" }, DRAFT, { name: "studio.new.nameNeeded" }),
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
      name: "studio.new.nameNeeded",
      endsAt: "events.invalid.endsAt",
      venueLat: "studio.details.lat",
      venueLng: "studio.details.lng",
      venueRadius: "studio.details.radius",
      joinMethods: "studio.details.oneWay",
    });
  });

  it("does not ask for a pin", () => {
    expect(wrong({ venueLat: "", venueLng: "" })).toEqual({});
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
