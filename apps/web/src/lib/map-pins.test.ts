import { describe, expect, it } from "vitest";
import { translatorFor } from "#src/lib/language.ts";
import { detailsOf, drawnPins, pinNamed, pinsFound, type Signing } from "#src/lib/map-pins.ts";
import { teamMap, teamPin, teamSponsor } from "#src/lib/maps.test-data.ts";
import { newPin } from "#src/lib/pin-form.ts";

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
