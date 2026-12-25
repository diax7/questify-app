import type { AchievementAdmin, ItemAdmin } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { byTab, entriesOf, findEntries, type CatalogDocs } from "#src/lib/catalog-find.ts";

const item = (id: string, en: string, ar: string, source: ItemAdmin["source"]): ItemAdmin => ({
  id,
  kind: "frame",
  name: { ar, en },
  visualKey: "frame-01",
  source,
  locked: { art: null },
  revertible: false,
});

const hunter: AchievementAdmin = {
  id: "quests",
  position: 1,
  name: { ar: "صائد المهام", en: "Quest Hunter" },
  metric: "quests",
  visualKey: "quests",
  bronze: 12,
  silver: 50,
  gold: 120,
  item: { itemId: "compass", tier: "gold" },
  revertible: false,
};

const docs: CatalogDocs = {
  table: {
    levels: [
      { level: 1, xpFrom: 0, itemId: null, reached: true },
      { level: 2, xpFrom: 1200, itemId: null, reached: true },
      { level: 12, xpFrom: 7700, itemId: "horizon", reached: false },
      { level: 112, xpFrom: 90000, itemId: null, reached: false },
    ],
    revertible: false,
  },
  titles: {
    titles: [
      { levelFrom: 1, name: { ar: "رحّالة", en: "Traveler" } },
      { levelFrom: 2, name: { ar: "مغامر", en: "Adventurer" } },
    ],
    revertible: false,
  },
  items: [
    item("horizon", "Horizon frame", "إطار الأفق", { level: 12 }),
    item("compass", "Compass ring", "حلقة البوصلة", {
      achievement: { id: "quests", tier: "gold" },
    }),
  ],
  achievements: [hunter],
  templates: [
    {
      key: "festival",
      position: 1,
      name: { ar: "مهرجان", en: "Festival" },
      description: { ar: "", en: "" },
      body: {},
      enabled: true,
      updatedAt: "2026-12-25T08:00:00.000Z",
      revertible: false,
    },
  ],
  amounts: {
    xp: {
      questXp: 50,
      dailyFinishXp: 20,
      dailyRightXp: 5,
      dailyWordXp: 30,
      bronzeXp: 100,
      silverXp: 200,
      goldXp: 400,
    },
    stored: { xp: false },
    revertible: false,
  },
};

/** What a search shows, row by row: "levels level-12 | Level 12 · 7,700 XP · Horizon frame". */
const search = (query: string, language: "ar" | "en" = "en"): readonly string[] =>
  findEntries(query, entriesOf(docs, language)).map(
    ({ tab, edit, title, facts }) => `${tab} ${edit ?? "-"} | ${[title, ...facts].join(" · ")}`,
  );

describe("the search over the whole catalog", () => {
  it("finds a level first by its number, then what it gives, and no number that only holds it", () => {
    expect(search("12")).toEqual([
      "levels level-12 | Level 12 · 7,700 XP · Horizon frame",
      "items horizon | Horizon frame · Frame · Level 12",
    ]);
    expect(search("١٢")).toEqual(search("12"));
    expect(search("level 12")).toEqual(search("12"));
    expect(search("المستوى 12")).toEqual(search("12"));
  });

  it("finds a level by where it starts, with or without the comma", () => {
    const level = ["levels level-12 | Level 12 · 7,700 XP · Horizon frame"];
    expect(search("7,700")).toEqual(level);
    expect(search("7700")).toEqual(level);
    expect(search("٧٬٧٠٠")).toEqual(level);
    expect(search("770")).toEqual([]);
  });

  it("finds names in both languages, whichever the page is in", () => {
    expect(search("festival", "ar")).toEqual(["templates festival | مهرجان"]);
    expect(search("مهرجان")).toEqual(["templates festival | Festival"]);
    expect(search("المغامر")).toEqual(["levels title-1 | Adventurer · Levels 2 to 112"]);
  });

  it("finds a reward with what gives it, and what is paid in XP awards", () => {
    expect(search("compass")).toEqual([
      "items compass | Compass ring · Frame · Gold · Quest Hunter",
      "achievements quests | Quest Hunter · Quests done · Compass ring",
    ]);
    expect(search("each quest")).toEqual(["amounts questXp | Each quest · 50 XP"]);
  });

  it("opens nothing for the first level, where everybody begins", () => {
    expect(search("level 1")).toEqual([
      "levels - | Level 1 · 0 XP",
      "levels title-0 | Traveler · Level 1",
    ]);
  });

  it("puts what it found under the names of the tabs, levels first", () => {
    const groups = byTab(findEntries("frame", entriesOf(docs, "en")));
    expect(groups.map(({ label, rows }) => [label, rows.length])).toEqual([
      ["hq.catalog.levels", 1],
      ["console.catalog.tab.items", 2],
    ]);
  });
});
