import { describe, expect, it } from "vitest";
import { questFactsSchema, questPlaceAndTimeSchema } from "#src/quests/facts";

const FACTS = {
  placeName: { ar: "القاعة ب", en: "Hall B" },
  minutes: 15,
  difficulty: "medium",
  tip: { ar: "ابدأ من البوابة", en: null },
};
const NONE = { placeName: null, minutes: null, difficulty: null, tip: null };

describe("a quest's facts in an answer", () => {
  it("reads the four facts, whatever else the quest holds", () => {
    const pin = { lat: 24.7, lng: 46.7, radiusM: 100 };
    expect(questFactsSchema.parse({ id: "q-1", place: pin, ...FACTS })).toEqual(FACTS);
  });

  it("reads a quest without them, and one from an older server, as having none", () => {
    expect(questFactsSchema.parse(NONE)).toEqual(NONE);
    expect(questFactsSchema.parse({ id: "q-1" })).toEqual(NONE);
  });

  it.each([
    ["a place that is a pin", { placeName: { lat: 24.7, lng: 46.7 } }, "placeName"],
    ["minutes that are no number", { minutes: "15" }, "minutes"],
    ["no minutes at all", { minutes: 0 }, "minutes"],
    ["a difficulty this version does not know", { difficulty: "legendary" }, "difficulty"],
    ["a tip that is plain text", { tip: "Go early" }, "tip"],
  ])("leaves out %s and keeps the rest", (_what, damaged, field) => {
    expect(questFactsSchema.parse({ ...FACTS, ...damaged })).toEqual({ ...FACTS, [field]: null });
  });

  it("reads the place and the minutes beside a title", () => {
    const { placeName, minutes } = FACTS;
    expect(questPlaceAndTimeSchema.parse(FACTS)).toEqual({ placeName, minutes });
    expect(questPlaceAndTimeSchema.parse({})).toEqual({ placeName: null, minutes: null });
  });
});
