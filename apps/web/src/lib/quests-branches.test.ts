import { describe, expect, it } from "vitest";
import { questDraftOf, type QuestView } from "#src/lib/quests.ts";

/** Pins every branch of `questDraftOf` (inputs to outputs) so its split is provably neutral. */

const QUEST: QuestView = {
  id: "q1",
  categoryId: "c1",
  type: "enter_code",
  title: { ar: "الرمز", en: null },
  description: { ar: null, en: null },
  points: 15,
  repeatCap: 2,
  opensAt: "2030-11-01T07:00:00.000Z",
  closesAt: null,
  visible: true,
  position: 0,
  config: { code: "NAJD2030" },
  verification: [],
  itemId: "i1",
  place: null,
  pollSentAt: null,
};

describe("questDraftOf branch table", () => {
  const zone = "Asia/Riyadh";
  const PAST = "2020-01-01T07:00:00.000Z";
  const FUTURE = "2099-01-01T07:00:00.000Z";
  const NO_FACTS = {
    placeNameAr: "",
    placeNameEn: "",
    minutes: "",
    difficulty: "",
    tipAr: "",
    tipEn: "",
  };
  const NO_BONUS = {
    firstBonusOn: false,
    firstBonusPoints: 10,
    firstBonusSlots: 10,
    firstBonusSaved: null,
  };

  it.each([
    ["no flash field", {}, { flash: false, flashRunning: false }],
    ["flash false", { flash: false, flashLaunchedAt: PAST }, { flash: false, flashRunning: false }],
    [
      "launched by hand",
      { flash: true, flashLaunchedAt: FUTURE, opensAt: FUTURE },
      { flash: true, flashRunning: true },
    ],
    ["shown and started", { flash: true, opensAt: PAST }, { flash: true, flashRunning: true }],
    [
      "shown, not yet started",
      { flash: true, opensAt: FUTURE },
      { flash: true, flashRunning: false },
    ],
    [
      "hidden though started",
      { flash: true, visible: false, opensAt: PAST },
      { flash: true, flashRunning: false },
    ],
    ["without an opening", { flash: true, opensAt: null }, { flash: true, flashRunning: false }],
    [
      "launchedAt null",
      { flash: true, flashLaunchedAt: null, opensAt: FUTURE },
      { flash: true, flashRunning: false },
    ],
  ])("flash: %s", (_name, change, expected) => {
    expect(questDraftOf({ ...QUEST, ...change } as QuestView, zone)).toMatchObject(expected);
  });

  it.each([
    ["no first bonus field", {}, NO_BONUS],
    ["first bonus null", { firstBonus: null }, NO_BONUS],
    [
      "first bonus set",
      { firstBonus: { points: 25, slots: 7, given: 2, left: 5, locked: true } },
      {
        firstBonusOn: true,
        firstBonusPoints: 25,
        firstBonusSlots: 7,
        firstBonusSaved: { points: 25, slots: 7, given: 2, left: 5, locked: true },
      },
    ],
  ])("first bonus: %s", (_name, change, expected) => {
    const draft = questDraftOf({ ...QUEST, ...change }, zone);
    expect(draft).toMatchObject(expected);
    expect(draft.firstBonusStop).toBe(false);
  });

  it("maps every field of a plain quest, null texts and item to empty strings", () => {
    expect(
      questDraftOf(
        {
          ...QUEST,
          title: { ar: null, en: "T" },
          description: { ar: "د", en: null },
          itemId: null,
          closesAt: "2030-11-01T08:30:00.000Z",
          visible: false,
        },
        zone,
      ),
    ).toEqual({
      type: "enter_code",
      categoryId: "c1",
      titleAr: "",
      titleEn: "T",
      descriptionAr: "د",
      descriptionEn: "",
      points: 15,
      repeatCap: 2,
      opensAt: "2030-11-01T10:00",
      closesAt: "2030-11-01T11:30",
      visible: false,
      config: { code: "NAJD2030" },
      verification: [],
      itemId: "",
      placeLat: "",
      placeLng: "",
      placeRadius: "100",
      pollSent: false,
      flash: false,
      flashRunning: false,
      ...NO_BONUS,
      firstBonusStop: false,
      ...NO_FACTS,
    });
  });

  it.each([
    ["none from an older API", {}, NO_FACTS],
    [
      "each of them empty",
      { placeName: null, minutes: null, difficulty: null, tip: null },
      NO_FACTS,
    ],
    [
      "all four",
      {
        placeName: { ar: "البوابة", en: null },
        minutes: 10,
        difficulty: "hard",
        tip: { ar: null, en: "Look up" },
      },
      {
        placeNameAr: "البوابة",
        placeNameEn: "",
        minutes: "10",
        difficulty: "hard",
        tipAr: "",
        tipEn: "Look up",
      },
    ],
    ["one this version does not know", { difficulty: "brutal", minutes: "ten" }, NO_FACTS],
  ])("facts a player reads before starting: %s", (_name, change, expected) => {
    expect(questDraftOf({ ...QUEST, ...change } as QuestView, zone)).toMatchObject(expected);
  });

  it("holds a place, an item and a sent poll as typed text and flags", () => {
    expect(
      questDraftOf(
        { ...QUEST, itemId: "i9", place: { lat: 1.5, lng: -2, radiusM: 30 }, pollSentAt: PAST },
        zone,
      ),
    ).toMatchObject({
      itemId: "i9",
      placeLat: "1.5",
      placeLng: "-2",
      placeRadius: "30",
      pollSent: true,
    });
  });

  it("puts a passport's steps into its config, and leaves other configs alone", () => {
    const config = { needed: 1 };
    const step = { id: "s", name: { ar: null, en: null }, position: 0 };
    expect(
      questDraftOf({ ...QUEST, type: "passport", config, steps: [step] }, zone).config,
    ).toEqual({
      needed: 1,
      steps: [{ id: "s", saved: true, text: {} }],
    });
    expect(questDraftOf({ ...QUEST, type: "passport", config }, zone).config).toEqual({
      needed: 1,
      steps: [],
    });
    expect(questDraftOf({ ...QUEST, config, steps: [step] }, zone).config).toBe(config);
  });
});
