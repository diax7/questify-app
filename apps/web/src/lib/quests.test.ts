import { describe, expect, it } from "vitest";
import {
  blankQuest,
  categoryRuleNotes,
  createQuestBody,
  editQuestBody,
  hasPlace,
  questDraftOf,
  textFor,
  type CategoryView,
  type QuestDraft,
  type QuestView,
} from "#src/lib/quests.ts";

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

describe("textFor", () => {
  it("uses the page's language and falls back to the other", () => {
    expect(textFor({ ar: "أ", en: "B" }, "en")).toBe("B");
    expect(textFor({ ar: "أ", en: null }, "en")).toBe("أ");
    expect(textFor({ ar: null, en: "B" }, "ar")).toBe("B");
    expect(textFor({ ar: null, en: null }, "ar")).toBe("");
  });
});

describe("quest bodies", () => {
  const before = questDraftOf(QUEST, "Asia/Riyadh");

  it("shows the times in the event's zone, empty when not set", () => {
    expect(before).toMatchObject({ opensAt: "2030-11-01T10:00", closesAt: "", titleEn: "" });
  });

  it("creates with everything, empty times as none", () => {
    expect(createQuestBody({ ...blankQuest("c1"), titleEn: "Find" })).toEqual({
      type: "scan_qr",
      categoryId: "c1",
      title: { ar: "", en: "Find" },
      description: { ar: "", en: "" },
      points: 10,
      repeatCap: 1,
      flash: false,
      opensAt: null,
      closesAt: null,
      visible: true,
      config: {},
      verification: ["quest_qr"],
      itemId: null,
      place: null,
      placeName: null,
      minutes: null,
      difficulty: null,
      tip: null,
    });
  });

  it("sends the four facts a player reads before starting, and takes one away when it is emptied", () => {
    const told: QuestDraft = {
      ...before,
      placeNameAr: "البوابة",
      minutes: "10",
      difficulty: "easy",
      tipEn: "Look up",
    };
    const sent = {
      placeName: { ar: "البوابة", en: "" },
      minutes: 10,
      difficulty: "easy",
      tip: { ar: "", en: "Look up" },
    };
    expect(createQuestBody(told)).toMatchObject(sent);
    expect(editQuestBody(told, before)).toEqual(sent);
    expect(editQuestBody({ ...told, placeNameAr: " ", minutes: "" }, told)).toEqual({
      placeName: null,
      minutes: null,
    });
  });

  it("sends a flash quest's flag and window, never a running one's window (T-307)", () => {
    const draft = { ...blankQuest("c1"), titleEn: "Drop", flash: true, visible: false };
    expect(createQuestBody(draft)).toMatchObject({ flash: true, visible: false, opensAt: null });
    const running = { ...draft, visible: true, flashRunning: true };
    expect(createQuestBody(running)).not.toHaveProperty("closesAt");
  });

  it("never sends a live poll's window: Send and Close set it (T-306)", () => {
    const live = {
      ...blankQuest("c1"),
      type: "vote" as const,
      titleEn: "Next?",
      opensAt: "2030-11-01T10:00",
      config: { options: [], live: { choices: "one", results: "never", minutes: 5 } },
    };
    const body = createQuestBody(live);
    expect(body).not.toHaveProperty("visible");
    expect(body).not.toHaveProperty("opensAt");
    expect(body).not.toHaveProperty("closesAt");
    expect(
      questDraftOf({ ...QUEST, pollSentAt: "2030-11-01T07:00:00.000Z" }, "Asia/Riyadh").pollSent,
    ).toBe(true);
    expect(before.pollSent).toBe(false);
  });

  it("edits with only what changed", () => {
    expect(editQuestBody(before, before)).toEqual({});
    expect(editQuestBody({ ...before, points: 20, opensAt: "", visible: false }, before)).toEqual({
      points: 20,
      opensAt: null,
      visible: false,
    });
    expect(editQuestBody({ ...before, config: { code: "TABUK31" } }, before)).toEqual({
      config: { code: "TABUK31" },
    });
    expect(editQuestBody({ ...before, itemId: "" }, { ...before, itemId: "i1" })).toEqual({
      itemId: null,
    });
    expect(editQuestBody({ ...before, itemId: "i2" }, before)).toEqual({ itemId: "i2" });
  });
});

describe("a stage's rules (T-304)", () => {
  it("notes a category's order, opening, unlock and bonus, and nothing for none", () => {
    const base: CategoryView = {
      id: "c1",
      name: { ar: null, en: "Two" },
      position: 1,
      orderMode: "any",
      opensAt: null,
      unlockAfter: null,
      completionBonus: 0,
      refresh: "none",
      hidden: false,
      itemId: null,
      quests: [],
    };
    const one = { ...base, id: "c0", name: { ar: null, en: "One" } };
    expect(categoryRuleNotes(base, [one, base])).toEqual([]);
    const ruled = {
      ...base,
      orderMode: "in_order" as const,
      opensAt: "2030-11-01T13:00:00.000Z",
      unlockAfter: "c0",
      completionBonus: 50,
    };
    expect(categoryRuleNotes(ruled, [one, ruled])).toEqual([
      { kind: "inOrder" },
      { kind: "opens", at: "2030-11-01T13:00:00.000Z" },
      { kind: "unlockAfter", name: { ar: null, en: "One" } },
      { kind: "bonus", points: 50 },
    ]);
    expect(categoryRuleNotes({ ...ruled, unlockAfter: "gone" }, [ruled])).toHaveLength(3);
    const secret = { ...base, refresh: "daily" as const, hidden: true };
    expect(categoryRuleNotes(secret, [secret])).toEqual([
      { kind: "resets", refresh: "daily" },
      { kind: "hidden" },
    ]);
  });
});

describe("passport quests (T-304b)", () => {
  const PASSPORT: QuestView = {
    ...QUEST,
    type: "passport",
    repeatCap: 1,
    config: { needed: 2 },
    steps: [
      { id: "s1", name: { ar: "أ", en: null }, position: 0 },
      { id: "s2", name: { ar: null, en: "B" }, position: 1 },
    ],
  };

  it("holds the steps in the form and sends them beside the config, saved ones by id", () => {
    const draft = questDraftOf(PASSPORT, "Asia/Riyadh");
    const steps = draft.config["steps"] as { id: string; text: object; saved?: boolean }[];
    expect(steps).toEqual([
      { id: "s1", saved: true, text: { ar: "أ" } },
      { id: "s2", saved: true, text: { en: "B" } },
    ]);
    const added = {
      ...draft,
      config: { ...draft.config, steps: [...steps, { id: "new", text: { en: "C" } }] },
    };
    expect(editQuestBody(added, draft)).toEqual({
      steps: [
        { id: "s1", name: { ar: "أ", en: "" } },
        { id: "s2", name: { ar: "", en: "B" } },
        { name: { ar: "", en: "C" } },
      ],
    });
    expect(createQuestBody(draft)).toMatchObject({ type: "passport", config: { needed: 2 } });
    expect(createQuestBody(draft)["config"]).not.toHaveProperty("steps");
  });
});

describe("quest places (T-303b)", () => {
  const SPOT: QuestView = {
    ...QUEST,
    type: "scan_qr",
    config: {},
    verification: ["quest_qr"],
    place: { lat: 24.7136, lng: 46.6753, radiusM: 150 },
  };

  it("holds a saved place as typed text and shows the default radius without one", () => {
    expect(questDraftOf(SPOT, "Asia/Riyadh")).toMatchObject({
      placeLat: "24.7136",
      placeLng: "46.6753",
      placeRadius: "150",
    });
    expect(questDraftOf({ ...SPOT, place: null }, "Asia/Riyadh")).toMatchObject({
      placeLat: "",
      placeLng: "",
      placeRadius: "100",
    });
  });

  it("sends the place as numbers on a spot type, and null when no pin is typed", () => {
    const draft = questDraftOf(SPOT, "Asia/Riyadh");
    expect(createQuestBody(draft)["place"]).toEqual({ lat: 24.7136, lng: 46.6753, radiusM: 150 });
    expect(createQuestBody({ ...draft, placeLat: "", placeLng: "" })["place"]).toBeNull();
  });

  it("sends no place for a type that cannot have one", () => {
    const vote = { ...blankQuest("c1"), type: "vote" as const, placeLat: "24", placeLng: "46" };
    expect(createQuestBody(vote)).not.toHaveProperty("place");
    expect(hasPlace("vote")).toBe(false);
    expect(hasPlace("challenge")).toBe(true);
  });

  it("edits with the place only when it changed, null when cleared", () => {
    const before = questDraftOf(SPOT, "Asia/Riyadh");
    expect(editQuestBody(before, before)).toEqual({});
    expect(editQuestBody({ ...before, placeRadius: "300" }, before)).toEqual({
      place: { lat: 24.7136, lng: 46.6753, radiusM: 300 },
    });
    expect(editQuestBody({ ...before, placeLat: "", placeLng: "" }, before)).toEqual({
      place: null,
    });
  });
});
