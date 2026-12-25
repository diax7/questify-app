import { MAP_PIN_KINDS, mapPinBodySchema } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { translatorFor } from "#src/lib/language.ts";
import { teamPin } from "#src/lib/maps.test-data.ts";
import {
  newPin,
  pinBody,
  pinName,
  pinProblems,
  pinTyped,
  refusedPin,
  type Naming,
} from "#src/lib/pin-form.ts";

const QUEST = "33333333-3333-4333-8333-333333333333";
const AT = { x: 120, y: 340 };
const naming = (language: "ar" | "en"): Naming => ({
  language,
  t: translatorFor(language),
  quests: new Map([[QUEST, "Lantern quiz"]]),
});

const refusal = (code: string, issue?: string) =>
  refusedPin({ error: { code, message: { ar: "", en: "" } }, code, details: { issue } });

describe("the form of a pin", () => {
  it("sends only what a pin of its kind has, and the server takes it", () => {
    const all = {
      ...newPin(AT),
      questId: QUEST,
      nameEn: " Tent ",
      detailsAr: "بجانب البوابة",
    };
    expect(pinBody({ ...all, kind: "quest" })).toEqual({ kind: "quest", questId: QUEST, ...AT });
    expect(pinBody({ ...all, kind: "section" })).toEqual({
      kind: "section",
      amenity: null,
      nameAr: null,
      nameEn: "Tent",
      detailsAr: "بجانب البوابة",
      detailsEn: null,
      ...AT,
    });
    expect(pinBody({ ...all, kind: "amenity", amenity: "food" })).toMatchObject({
      amenity: "food",
    });
    for (const kind of MAP_PIN_KINDS) {
      expect(mapPinBodySchema.safeParse(pinBody({ ...all, kind })).success, kind).toBe(true);
    }
  });

  it("gives a saved pin back as it was", () => {
    const pin = teamPin({ kind: "amenity", amenity: "info", nameEn: null, detailsEn: "Open late" });
    const { id: _id, questId: _none, ...body } = pin;
    expect(pinBody(pinTyped(pin))).toEqual(body);
  });

  it("says what is missing: the quest of a quest's pin, or a name in one language", () => {
    const empty = newPin(AT);
    expect(pinProblems(empty)).toEqual({ name: { says: "maps.issue.name" } });
    expect(pinProblems({ ...empty, nameAr: "  ", kind: "section" })).toHaveProperty("name");
    expect(pinProblems({ ...empty, nameAr: "الخيمة" })).toEqual({});
    expect(pinProblems({ ...empty, kind: "amenity" })).toEqual({});
    expect(pinProblems({ ...empty, kind: "quest" })).toEqual({
      quest: { says: "maps.issue.questId" },
    });
    expect(pinProblems({ ...empty, kind: "quest", questId: QUEST })).toEqual({});
  });

  it("puts what the server refused under its field", () => {
    expect(refusal("invalid_map", "y")).toEqual({ place: { says: "maps.issue.place" } });
    expect(refusal("invalid_map", "detailsAr")).toEqual({
      details: { says: "maps.issue.detailsAr" },
    });
    expect(refusal("invalid_map", "something")).toBeUndefined();
    expect(refusal("map_quest_pinned")).toEqual({ quest: { says: "error.mapQuestPinned" } });
    expect(refusal("map_event_closed")).toBeUndefined();
  });
});

describe("what a pin is called", () => {
  it("is its quest, its own name in this language or the other, or what the service is", () => {
    const quest = { ...newPin(AT), kind: "quest", questId: QUEST } as const;
    expect(pinName(quest, naming("en"))).toBe("Lantern quiz");
    expect(pinName({ ...quest, questId: "gone" }, naming("en"))).toBe("");
    const tent = { ...newPin(AT), nameAr: "الخيمة" };
    expect(pinName(tent, naming("en"))).toBe("الخيمة");
    expect(pinName({ ...tent, nameEn: "Tent" }, naming("en"))).toBe("Tent");
    const service = { ...newPin(AT), kind: "amenity" } as const;
    expect(pinName(service, naming("en"))).toBe("Prayer room");
    expect(pinName({ ...service, nameEn: "Quiet room" }, naming("en"))).toBe("Quiet room");
    expect(pinName(newPin(AT), naming("ar"))).toBe("");
  });
});
