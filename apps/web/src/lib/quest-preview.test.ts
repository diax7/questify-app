import {
  DEFAULT_LAYOUT,
  DEFAULT_TERMS,
  NO_EVENT_TEXTS,
  QUEST_TYPE_NAMES,
  REGISTRIES,
  composeConfig,
  previewBodies,
  withLegal,
  type PreviewCategory,
  type PreviewTeam,
} from "@questify/shared";
import { describe, expect, it } from "vitest";
import { previewQuest, withQuest } from "#src/lib/quest-preview.ts";
import { blankQuest, type QuestDraft } from "#src/lib/quests.ts";

const NEW = "00000000-0000-4000-8000-0000000000aa";

/** What `GET /v1/config` answers, made with the same code. */
const PLATFORM = JSON.parse(
  JSON.stringify(withLegal(composeConfig(REGISTRIES, {}, undefined), [])),
) as unknown;

const words = (en: string) => ({ ar: null, en });

const stage = (id: string, change: Partial<PreviewCategory> = {}): PreviewCategory => ({
  id,
  name: words(id),
  orderMode: "any",
  opensAt: null,
  unlockAfter: null,
  completionBonus: 0,
  refresh: "none",
  hidden: false,
  quests: [],
  ...change,
});

const saved = previewQuest("old", { ...blankQuest("a"), titleEn: "Old", points: 5 }, {
  event: { startsAt: "", endsAt: "", timezone: "Asia/Riyadh" },
} as PreviewTeam);

const TEAM = {
  config: null,
  translations: null,
  event: {
    id: "00000000-0000-4000-8000-000000000001",
    joinCode: "LANTERN",
    name: words("Lantern"),
    kind: "physical",
    access: "public",
    venue: words("Hall"),
    venuePin: null,
    timezone: "Asia/Riyadh",
    startsAt: "2030-11-01T13:00:00.000Z",
    endsAt: "2030-11-01T19:00:00.000Z",
  },
  features: [
    { key: "miniGames", state: "off" },
    { key: "flashQuests", state: "off" },
    { key: "shop", state: "off" },
  ],
  look: {
    branding: { accent: "default" },
    terms: DEFAULT_TERMS,
    texts: NO_EVENT_TEXTS,
    layout: DEFAULT_LAYOUT,
  },
  categories: [stage("a", { quests: [saved] }), stage("b")],
  rewards: [],
  shop: null,
  rankPrizes: [],
  streak: null,
  sponsors: [],
  maps: [],
  sessions: [],
  pictures: {},
} as unknown as PreviewTeam;

const draft = (change: Partial<QuestDraft> = {}): QuestDraft => ({
  ...blankQuest("a"),
  titleEn: "New",
  ...change,
});
const at = (team: PreviewTeam, id: string) => {
  const holds = team.categories.find(({ quests }) => quests.some((quest) => quest.id === id));
  return { stage: holds, quest: holds?.quests.find((quest) => quest.id === id) };
};

describe("the quest somebody writes, in the event on the phone", () => {
  it("stands at the end of its stage while it is new, and in its own place once it is saved", () => {
    const fresh = withQuest(TEAM, NEW, draft());
    expect(fresh.categories[0]?.quests.map(({ id }) => id)).toEqual(["old", NEW]);
    const edited = withQuest(TEAM, "old", draft({ titleEn: "Better" }));
    expect(edited.categories[0]?.quests.map(({ title }) => title.en)).toEqual(["Better"]);
  });

  it("goes with its stage when another one is chosen", () => {
    const moved = withQuest(TEAM, "old", draft({ categoryId: "b" }));
    expect(moved.categories.map(({ quests }) => quests.length)).toEqual([0, 1]);
  });

  it("leaves the event as it was", () => {
    withQuest(TEAM, "old", draft({ titleEn: "Better" }));
    expect(TEAM.categories[0]?.quests[0]?.title.en).toBe("Old");
  });
});

describe("what would keep a quest from a player does not keep it from the phone", () => {
  it("a quest that is hidden", () => {
    expect(previewQuest(NEW, draft({ visible: false }), TEAM).visible).toBe(true);
  });

  it("a stage that is hidden, waits for its time or for another, or goes in order", () => {
    const locked = stage("a", {
      hidden: true,
      opensAt: "2030-11-01T18:00:00.000Z",
      unlockAfter: "b",
      orderMode: "in_order",
    });
    const team = withQuest({ ...TEAM, categories: [locked, stage("b")] }, NEW, draft());
    expect(at(team, NEW).stage).toMatchObject({
      hidden: false,
      opensAt: null,
      unlockAfter: null,
      orderMode: "any",
    });
  });

  it("a kind the event has switched off, and no other switch goes with it", () => {
    const { features } = withQuest(TEAM, NEW, draft({ type: "game" }));
    expect(features).toEqual([
      { key: "miniGames", state: "on" },
      { key: "flashQuests", state: "on" },
      { key: "shop", state: "off" },
    ]);
  });

  it("a flash quest that has not been launched: it is drawn while it runs", () => {
    const flash = previewQuest(NEW, draft({ flash: true, visible: false }), TEAM);
    expect(flash).toMatchObject({
      flash: true,
      opensAt: TEAM.event.startsAt,
      closesAt: TEAM.event.endsAt,
    });
  });

  it("a live poll that has not been sent: its page is the vote", () => {
    const config = { options: [], live: { choices: "one", results: "never", minutes: 5 } };
    expect(previewQuest(NEW, draft({ type: "vote", config }), TEAM).config).toEqual({
      options: [],
    });
  });
});

describe("a field that is half written", () => {
  it("is drawn as if it were empty", () => {
    const half = draft({
      titleAr: "  ",
      points: Number.NaN,
      repeatCap: Number.NaN,
      opensAt: "2030-11-",
      placeLat: "24.7",
      minutes: "1.5",
      firstBonusOn: true,
      firstBonusPoints: Number.NaN,
    });
    expect(previewQuest(NEW, half, TEAM)).toMatchObject({
      title: { ar: null, en: "New" },
      points: 0,
      repeatCap: 1,
      opensAt: null,
      place: null,
      placeName: null,
      minutes: null,
      difficulty: null,
      tip: null,
      firstBonus: null,
    });
  });

  it("is drawn as soon as it can be read", () => {
    const whole = draft({
      opensAt: "2030-11-01T17:00",
      placeLat: "24.7",
      placeLng: "46.6",
      placeNameEn: "Hall 2",
      minutes: "5",
      difficulty: "easy",
      tipAr: "ابدأ من البوابة",
      firstBonusOn: true,
      firstBonusPoints: 20,
      firstBonusSlots: 10,
      firstBonusSaved: { points: 20, slots: 10, given: 4, left: 6, locked: true },
    });
    expect(previewQuest(NEW, whole, TEAM)).toMatchObject({
      opensAt: "2030-11-01T14:00:00.000Z",
      place: { lat: 24.7, lng: 46.6, radiusM: 100 },
      placeName: { ar: "", en: "Hall 2" },
      minutes: 5,
      difficulty: "easy",
      tip: { ar: "ابدأ من البوابة", en: "" },
      firstBonus: { points: 20, slots: 10, left: 6 },
    });
  });
});

describe("every kind", () => {
  it.each(QUEST_TYPE_NAMES)("%s is on the phone, open", (type) => {
    const team = withQuest({ ...TEAM, config: PLATFORM }, NEW, draft({ type, visible: false }));
    const body = previewBodies(team, "first", new Date("2030-10-01T00:00:00Z"));
    const list = body?.[`/v1/events/${TEAM.event.id}/quests`] as {
      categories: { quests: { id: string; state: string }[] }[];
    };
    const quests = list.categories.flatMap((category) => category.quests);
    expect(quests.find(({ id }) => id === NEW)).toMatchObject({ state: "open" });
  });
});

describe("a passport's spots", () => {
  it("are the ones being typed, in their order, an unwritten name as none", () => {
    const steps = [
      { id: "one", text: { en: "Gate" }, saved: true },
      { id: "two", text: { ar: " " } },
    ];
    const quest = previewQuest(
      NEW,
      draft({ type: "passport", config: { needed: 1, steps } }),
      TEAM,
    );
    expect(quest.steps).toEqual([
      { id: "one", name: { ar: null, en: "Gate" } },
      { id: "two", name: { ar: null, en: null } },
    ]);
    expect(quest.config).toEqual({ needed: 1 });
  });

  it("belong to no other kind", () => {
    expect(previewQuest(NEW, draft(), TEAM)).not.toHaveProperty("steps");
  });
});
