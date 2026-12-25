import { describe, expect, it } from "vitest";
import { unplacedOf, type Event } from "#src/lib/map-unplaced.ts";
import { teamMap, teamPin, teamSponsor } from "#src/lib/maps.test-data.ts";

const TENT = { ar: "خيمة الصقور", en: "Falcon tent" };
const event: Event = {
  maps: [],
  quests: ["quiz", "walk"],
  places: [TENT],
  sponsors: [teamSponsor(), teamSponsor({ id: "far", nameEn: "Palm & Thread", booth: null })],
  prizes: true,
};
const namesOf = (given: Event) =>
  unplacedOf(given).map(({ pin }) => (pin.kind === "quest" ? pin.questId : pin.nameEn));

describe("what has no pin yet", () => {
  it("is every stage, the prize desk, each sponsor with a booth, and then the quests", () => {
    expect(namesOf(event)).toEqual(["Falcon tent", "Prize desk", "Seven Lamps", "quiz", "walk"]);
    expect(unplacedOf(event).map(({ pin }) => pin.kind)).toEqual([
      "section",
      "booth",
      "booth",
      "quest",
      "quest",
    ]);
  });

  it("is no longer what stands on any of the maps, by its name in either language", () => {
    const maps = [
      teamMap({ pins: [teamPin({ kind: "quest", questId: "quiz", nameEn: null })] }),
      teamMap({
        id: "grove",
        pins: [
          teamPin({ kind: "section", nameAr: "خيمة الصقور", nameEn: null }),
          teamPin({ nameEn: "seven lamps" }),
        ],
      }),
    ];
    expect(namesOf({ ...event, maps })).toEqual(["Prize desk", "walk"]);
  });

  it("has no prize desk in an event without a shop", () => {
    expect(namesOf({ ...event, prizes: false })).not.toContain("Prize desk");
  });

  it("knows each thing by a key of its own", () => {
    const keys = unplacedOf(event).map(({ key }) => key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
