import type { PreviewTeam } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { NEW_MAP } from "#src/lib/map-form.ts";
import { withMap, withPin, type PinKindNames } from "#src/lib/map-preview.ts";
import { teamMap, teamPin } from "#src/lib/maps.test-data.ts";
import { newPin, pinTyped } from "#src/lib/pin-form.ts";

const TEAM = {
  features: [
    { key: "maps", state: "hidden" },
    { key: "agenda", state: "off" },
  ],
  maps: [],
} as unknown as PreviewTeam;
const KINDS: PinKindNames = {
  section: { ar: "قسم", en: "Section" },
  booth: { ar: "جناح", en: "Booth" },
  quest: { ar: "مهمة", en: "Quest" },
  amenity: { ar: "خدمة", en: "Amenity" },
};
const NAMELESS = { ar: "الخريطة", en: "Map" };
const pin = teamPin();
const maps = [teamMap({ pins: [pin] }), teamMap({ id: "grove", nameEn: "Grove" })];

describe("a pin somebody writes, on the live phone", () => {
  it("stands on its map among the others, and the maps are there whatever hides them", () => {
    const typed = { ...newPin({ x: 10, y: 20 }), nameEn: "Coffee" };
    const team = withPin(TEAM, { maps, mapId: "map", id: "new" }, typed, KINDS);
    expect(team.features).toEqual([
      { key: "maps", state: "on" },
      { key: "agenda", state: "off" },
    ]);
    expect(team.maps[0]?.pins).toEqual([
      pin,
      teamPin({ id: "new", nameEn: "Coffee", x: 10, y: 20 }),
    ]);
    expect(team.maps[1]).toBe(maps[1]);
  });

  it("takes the place of the saved one, and is called what it is until it has a name", () => {
    const at = { maps, mapId: "map", id: "pin" };
    const typed = { ...pinTyped(pin), nameEn: "", x: 900 };
    expect(withPin(TEAM, at, typed, KINDS).maps[0]?.pins).toEqual([
      teamPin({ nameAr: "جناح", nameEn: "Booth", x: 900 }),
    ]);
    const service = { ...typed, kind: "amenity", amenity: "food" } as const;
    expect(withPin(TEAM, at, service, KINDS).maps[0]?.pins[0]).toMatchObject({
      kind: "amenity",
      amenity: "food",
      nameEn: null,
    });
  });
});

describe("a map somebody writes, on the live phone", () => {
  it("comes after the others while it is new, under a name of its own until it has one", () => {
    const size = { id: "picture", width: 1600, height: 1200 };
    const team = withMap(TEAM, { maps, id: "new", size }, NEW_MAP, NAMELESS);
    expect(team.maps.map(({ id }) => id)).toEqual(["map", "grove", "new"]);
    expect(team.maps[2]).toMatchObject({ nameAr: "الخريطة", nameEn: "Map", image: size, pins: [] });
  });

  it("keeps its pins and its place while its name and picture change", () => {
    const typed = { nameAr: "", nameEn: "Souk", image: null };
    const team = withMap(TEAM, { maps, id: "map", size: null }, typed, NAMELESS);
    expect(team.maps.map(({ id }) => id)).toEqual(["map", "grove"]);
    expect(team.maps[0]).toMatchObject({ nameAr: null, nameEn: "Souk", image: null, pins: [pin] });
  });
});
