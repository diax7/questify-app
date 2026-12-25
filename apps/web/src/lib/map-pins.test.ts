import { describe, expect, it } from "vitest";
import { translatorFor } from "#src/lib/language.ts";
import {
  detailsOf,
  drawnPins,
  madePin,
  movedPin,
  pinNamed,
  pinsFound,
  type Signing,
} from "#src/lib/map-pins.ts";
import { teamMap, teamPin, teamSponsor } from "#src/lib/maps.test-data.ts";
import { newPin, pinBody } from "#src/lib/pin-form.ts";

const signing: Signing = {
  naming: { language: "en", t: translatorFor("en"), quests: new Map([["stars", "Follow stars"]]) },
  sponsors: [teamSponsor()],
};

const pins = drawnPins(
  [
    teamPin({ id: "water", kind: "amenity", amenity: "toilets", nameEn: null }),
    teamPin({ id: "stand", nameAr: "ركن التمور", detailsEn: "Behind the main stage" }),
    teamPin({ id: "sponsor", nameEn: "Seven Lamps" }),
    teamPin({ id: "stage", kind: "section", nameEn: "Main stage" }),
    teamPin({ id: "quest", kind: "quest", questId: "stars", nameEn: null }),
  ],
  signing,
);
const found = (query: string) => pinsFound(pins, query).map(({ id }) => id);

describe("the pins of a map", () => {
  it("come as the keyboard goes through them: quests, stages, booths and services", () => {
    expect(pins.map(({ id }) => id)).toEqual(["quest", "stage", "stand", "sponsor", "water"]);
  });

  it("have their name and the sign players see", () => {
    expect(pins.map(({ name, sign }) => [name, sign.kind])).toEqual([
      ["Follow stars", "quest"],
      ["Main stage", "icon"],
      ["Dates stand", "icon"],
      ["Seven Lamps", "sponsor"],
      ["Toilets", "art"],
    ]);
  });

  it("are found by their name in either language and by what is said about their place", () => {
    expect(found("stars")).toEqual(["quest"]);
    expect(found("تمور")).toEqual(["stand"]);
    expect(found("main stage")).toEqual(["stage", "stand"]);
    expect(found("")).toHaveLength(pins.length);
    expect(found("camel")).toEqual([]);
  });

  it("say about their place what there is, in the page's language first", () => {
    const pin = { ...newPin({ x: 0, y: 0 }), detailsEn: "Gate 2" };
    expect(detailsOf(pin, "ar")).toBe("Gate 2");
    expect(detailsOf({ ...pin, detailsAr: "البوابة 2" }, "ar")).toBe("البوابة 2");
    expect(detailsOf({ ...pin, detailsAr: "البوابة 2" }, "en")).toBe("Gate 2");
  });
});

describe("the pin of a place", () => {
  const maps = [
    teamMap({ pins: [teamPin({ id: "quest", kind: "quest", questId: "a", nameEn: "Gate" })] }),
    teamMap({ id: "grove", pins: [teamPin({ id: "gate", nameAr: "البوابة", nameEn: "Gate" })] }),
  ];

  it("is on any of the maps, under its name in either language, and never a quest's own", () => {
    expect(pinNamed(maps, { ar: null, en: "gate " })?.id).toBe("gate");
    expect(pinNamed(maps, { ar: "البوابة", en: "Entrance" })?.id).toBe("gate");
    expect(pinNamed(maps, { ar: null, en: "Entrance" })).toBeUndefined();
    expect(pinNamed([], { ar: null, en: "Gate" })).toBeUndefined();
  });
});

describe("a pin that is moved", () => {
  const seen = teamPin({ id: "stand" });
  const to = { x: 700, y: 120 };

  it("keeps what somebody else has written about it since the page was read", () => {
    const renamed = teamPin({ id: "stand", nameEn: "Honey stand", detailsEn: "By the gate" });
    const maps = [teamMap(), teamMap({ id: "grove", pins: [teamPin(), renamed] })];
    expect(movedPin(maps, seen, to)).toEqual({
      kind: "booth",
      amenity: null,
      nameAr: null,
      nameEn: "Honey stand",
      detailsAr: null,
      detailsEn: "By the gate",
      ...to,
    });
  });

  it("goes as it was last seen when it is on no map any more", () => {
    expect(movedPin([teamMap()], seen, to)).toMatchObject({ nameEn: "Dates stand", ...to });
  });
});

const service = (id: string, amenity: "first_aid" | "toilets", x: number) =>
  teamPin({ id, kind: "amenity", amenity, nameEn: null, x, y: 500 });
const sent = (amenity: "first_aid" | "toilets", x: number) =>
  pinBody({ ...newPin({ x, y: 500 }), kind: "amenity", amenity });

describe("the pin that was just made", () => {
  const known = [teamPin({ id: "stand" })];

  it("is the one that was sent, also when another was put a moment before", () => {
    const first = [...known, service("aid", "first_aid", 500)];
    const both = [...first, service("toilets", "toilets", 590)];
    // Neither answer had come when the second was sent, so the page knew neither of them.
    expect(madePin(first, known, sent("first_aid", 500))?.id).toBe("aid");
    expect(madePin(both, known, sent("toilets", 590))?.id).toBe("toilets");
  });

  it("is not one that somebody else has put on the map meanwhile", () => {
    const answer = [
      ...known,
      teamPin({ id: "theirs", x: 10, y: 10 }),
      service("mine", "first_aid", 500),
    ];
    expect(madePin(answer, known, sent("first_aid", 500))?.id).toBe("mine");
    const twice = [service("before", "first_aid", 500), service("mine", "first_aid", 500)];
    expect(madePin(twice, [], sent("first_aid", 500))?.id).toBe("mine");
  });

  it("is a quest's own, and nothing in an answer without it", () => {
    const quest = teamPin({ id: "quest", kind: "quest", questId: "stars", nameEn: null });
    const body = pinBody({ ...newPin({ x: 400, y: 300 }), kind: "quest", questId: "stars" });
    expect(madePin([...known, quest], known, body)?.id).toBe("quest");
    expect(madePin(known, known, body)).toBeUndefined();
    expect(madePin([], known, body)).toBeUndefined();
  });
});
