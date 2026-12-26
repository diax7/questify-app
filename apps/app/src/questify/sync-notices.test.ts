import { describe, expect, it } from "vitest";
import {
  MESSAGES,
  NO_OVERRIDES,
  createTranslator,
  type Achievement,
  type Language,
  type QuestifySync,
} from "@questify/shared";
import type { Translate } from "#src/i18n/words.ts";
import { syncNotices, wroteSomething } from "#src/questify/sync-notices.ts";

const translate = createTranslator(MESSAGES, NO_OVERRIDES);
const tIn =
  (language: Language): Translate =>
  (key, params) =>
    translate(key, language, params);
/** What the lines say. */
const linesOf = (
  sync: QuestifySync,
  achievements: readonly Achievement[] | null,
  language: Language,
): string[] => syncNotices(sync, achievements, tIn(language), language).map(({ text }) => text);

const catalog: Achievement[] = [
  {
    id: "events-attended",
    name: { ar: "رحّالة", en: "Wanderer" },
    visualKey: "ach-first-steps",
    tier: "gold",
    progress: 15,
    next: null,
  },
];
const none: QuestifySync = {
  achievements: [],
  quests: [],
  levelUp: null,
  items: [],
  dailyStreak: null,
};

const given = (kind: "frame" | "character" | "title", visualKey: string | null) => ({
  achievementId: "top-ten",
  tier: "silver" as const,
  item: { id: visualKey ?? kind, kind, name: { ar: "ا", en: "A" }, visualKey },
});

describe("syncNotices", () => {
  it("makes no toast for a sync that wrote nothing", () => {
    expect(linesOf(none, catalog, "en")).toEqual([]);
    expect(wroteSomething(none)).toBe(false);
  });

  it("names the achievement and its tier in the screen's language", () => {
    const sync = {
      ...none,
      achievements: [{ id: "events-attended", tier: "bronze" as const, xp: 50 }],
    };
    expect(linesOf(sync, catalog, "en")).toEqual([
      "New achievement: Wanderer (Bronze), +50\u00a0XP",
    ]);
    expect(linesOf(sync, catalog, "ar")).toEqual(["إنجاز جديد: رحّالة (برونزي)، ‎+50\u00a0XP"]);
  });

  it("leaves the XP out when the tier paid none (the amount set to 0)", () => {
    const sync = {
      ...none,
      achievements: [{ id: "events-attended", tier: "bronze" as const, xp: 0 }],
    };
    expect(linesOf(sync, catalog, "en")).toEqual(["New achievement: Wanderer (Bronze)"]);
    expect(linesOf(sync, null, "en")).toEqual(["You unlocked a new achievement."]);
  });

  it("shows one toast for an achievement that jumped several tiers, at the highest", () => {
    const sync = {
      ...none,
      achievements: [
        { id: "events-attended", tier: "bronze" as const, xp: 50 },
        { id: "events-attended", tier: "gold" as const, xp: 300 },
        { id: "events-attended", tier: "silver" as const, xp: 150 },
      ],
    };
    expect(linesOf(sync, catalog, "en")).toEqual([
      "New achievement: Wanderer (Gold), +500\u00a0XP",
    ]);
  });

  it("still tells the player when the catalog did not load or does not know the achievement", () => {
    const sync = {
      ...none,
      achievements: [{ id: "events-attended", tier: "silver" as const, xp: 150 }],
    };
    expect(linesOf(sync, null, "en")).toEqual(["You unlocked a new achievement, +150\u00a0XP"]);
    expect(linesOf(sync, [], "ar")).toEqual(["فتحت إنجازًا جديدًا، ‎+150\u00a0XP"]);
  });

  it("says each Questify quest with its XP, in Western digits", () => {
    const sync = {
      ...none,
      quests: [
        {
          id: "6f1c7a0e-0000-4000-8000-000000000001",
          title: { ar: "العب في مدينتين", en: "Play in 2 cities" },
          xp: 300,
        },
      ],
    };
    expect(linesOf(sync, catalog, "en")).toEqual(["Quest done: Play in 2 cities (+300\u00a0XP)"]);
    expect(linesOf(sync, catalog, "ar")).toEqual([
      "أنجزت مهمة: العب في مدينتين (\u200e+300\u00a0XP)",
    ]);
  });

  it("counts a level-up alone as something written, with no toast of its own", () => {
    const sync = {
      ...none,
      levelUp: { level: 3, title: { ar: "مستكشف", en: "Explorer" }, items: [] },
    };
    expect(wroteSomething(sync)).toBe(true);
    expect(linesOf(sync, catalog, "en")).toEqual([]);
  });

  it("adds one toast for each daily streak milestone, after the quests (T-405b)", () => {
    const sync = {
      ...none,
      dailyStreak: {
        days: 7,
        today: true,
        next: { days: 14, xp: 150 },
        rewards: [
          { days: 3, xp: 50 },
          { days: 7, xp: 100 },
        ],
      },
    };
    expect(linesOf(sync, catalog, "en")).toEqual([
      "Streak of 3 days! +50\u00a0XP",
      "Streak of 7 days! +100\u00a0XP",
    ]);
    expect(linesOf(sync, catalog, "ar")[0]).toBe("سلسلة 3 أيام! ‎+50\u00a0XP");
  });

  it("makes no streak toast when nothing was paid or the streak is off, and counts a paid milestone as written", () => {
    const counted = { days: 2, today: true, next: { days: 3, xp: 50 }, rewards: [] };
    expect(linesOf({ ...none, dailyStreak: counted }, catalog, "en")).toEqual([]);
    expect(wroteSomething({ ...none, dailyStreak: counted })).toBe(false);
    const paid = { ...counted, days: 3, rewards: [{ days: 3, xp: 50 }] };
    expect(wroteSomething({ ...none, dailyStreak: paid })).toBe(true);
    expect(wroteSomething(none)).toBe(false);
  });

  it("adds a toast for each achievement item given, after the achievements and before the quests (T-404d)", () => {
    const ring = {
      id: "ring",
      kind: "frame" as const,
      name: { ar: "إطار الحوت", en: "Whale ring" },
      visualKey: "frame-16",
    };
    const sync = {
      ...none,
      achievements: [{ id: "events-attended", tier: "gold" as const, xp: 300 }],
      items: [{ achievementId: "events-attended", tier: "gold" as const, item: ring }],
      quests: [
        {
          id: "6f1c7a0e-0000-4000-8000-000000000001",
          title: { ar: "مهمة", en: "A quest" },
          xp: 10,
        },
      ],
    };
    expect(linesOf(sync, catalog, "en")).toEqual([
      "New achievement: Wanderer (Gold), +300\u00a0XP",
      "New reward: Whale ring",
      "Quest done: A quest (+10\u00a0XP)",
    ]);
    expect(linesOf(sync, catalog, "ar")[1]).toBe("مكافأة جديدة: إطار الحوت");
  });

  it("tells the player about an item given when no achievement moved up", () => {
    const ring = {
      id: "ring",
      kind: "frame" as const,
      name: { ar: "ا", en: "A ring" },
      visualKey: null,
    };
    const sync = {
      ...none,
      items: [{ achievementId: "top-ten", tier: "gold" as const, item: ring }],
    };
    expect(linesOf(sync, catalog, "en")).toEqual(["New reward: A ring"]);
  });

  it("shows what each line is about: the medal, the thing itself, the XP or the flame", () => {
    const sync = {
      ...none,
      achievements: [{ id: "events-attended", tier: "gold" as const, xp: 300 }],
      items: [given("frame", "frame-16"), given("character", "oryx"), given("title", null)],
      quests: [{ id: "q", title: { ar: "مهمة", en: "A quest" }, xp: 10 }],
      dailyStreak: { days: 3, today: true, next: null, rewards: [{ days: 3, xp: 50 }] },
    };
    expect(syncNotices(sync, catalog, tIn("en"), "en").map(({ art }) => art)).toEqual([
      "medal-gold",
      "frame-16",
      "avatar-oryx",
      "medal-silver",
      "xp",
      "flame",
    ]);
  });

  it("counts a sync that only gave an achievement item as something written (T-404c)", () => {
    const item = {
      id: "ring",
      kind: "frame" as const,
      name: { ar: "ا", en: "A" },
      visualKey: "frame-16",
    };
    const reward = { achievementId: "top-ten", tier: "gold" as const, item };
    expect(wroteSomething({ ...none, items: [reward] })).toBe(true);
  });
});
