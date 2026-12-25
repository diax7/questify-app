import { MAP_AMENITIES } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { WEB_ART } from "#src/lib/art-names.ts";
import { AMENITY_ART, signOf } from "#src/lib/map-signs.ts";
import { teamSponsor } from "#src/lib/maps.test-data.ts";
import { newPin } from "#src/lib/pin-form.ts";

const at = newPin({ x: 0, y: 0 });
const sponsor = teamSponsor();

describe("the sign of a pin", () => {
  it("is a lantern for a quest, and a picture for each service", () => {
    expect(signOf({ ...at, kind: "quest" }, [])).toEqual({ kind: "quest" });
    for (const amenity of MAP_AMENITIES) {
      const art = AMENITY_ART[amenity];
      expect(signOf({ ...at, kind: "amenity", amenity }, [])).toEqual({ kind: "art", art });
      expect(WEB_ART[art], amenity).toBeDefined();
    }
  });

  it("is the shelf of prizes for the desk where they are handed over, in either language", () => {
    for (const name of [{ nameAr: "مكتب الجوائز" }, { nameEn: "prize desk" }]) {
      expect(signOf({ ...at, ...name }, [])).toEqual({ kind: "art", art: "place-prizes" });
    }
  });

  it("is the logo of the sponsor whose name the place has", () => {
    expect(signOf({ ...at, nameEn: "Seven lamps" }, [sponsor])).toEqual({
      kind: "sponsor",
      sponsor,
    });
    expect(signOf({ ...at, nameEn: "Seven" }, [sponsor])).toEqual({ kind: "icon", icon: "store" });
  });

  it("is a stall for a booth and a flag for a section", () => {
    expect(signOf(at, [sponsor])).toEqual({ kind: "icon", icon: "store" });
    expect(signOf({ ...at, kind: "section" }, [])).toEqual({ kind: "icon", icon: "flag" });
  });
});
