import type {
  AchievementAdmin,
  ItemAdmin,
  LevelTitlesAdmin,
  TemplateAdmin,
  XpTableAdmin,
} from "@questify/shared";
import { describe, expect, it } from "vitest";
import {
  achievementBecoming,
  givenBy,
  itemBecoming,
  levelsBecoming,
  nameSteps,
  templateBecoming,
  type Becoming,
} from "#src/lib/console-becoming.ts";
import {
  achievementDraftOf,
  bodyText,
  levelTitlesDraftOf,
  newTemplateDraft,
  templateDraftOf,
} from "#src/lib/console-catalog.ts";
import { withLevelAdded, xpDraftOf } from "#src/lib/console-catalog-xp.ts";

const item = (id: string, en: string, ar: string, about: Partial<ItemAdmin> = {}): ItemAdmin => ({
  id,
  kind: "frame",
  name: { ar, en },
  visualKey: "frame-01",
  source: null,
  locked: { art: null },
  revertible: false,
  ...about,
});
const horizon = item("horizon", "Horizon frame", "إطار الأفق", { source: { level: 3 } });
const gems = item("gems", "Gem collector", "جامع الجواهر");
const compass = item("compass", "Compass ring", "حلقة البوصلة", {
  source: { achievement: { id: "events", tier: "gold" } },
});
const items = [horizon, gems, compass, item("two", "Two", "اثنان", { source: { level: 2 } })];

const table: XpTableAdmin = {
  levels: [
    { level: 1, xpFrom: 0, itemId: null, reached: true },
    { level: 2, xpFrom: 100, itemId: "two", reached: true },
    { level: 3, xpFrom: 7700, itemId: "horizon", reached: false },
  ],
  revertible: false,
};
const set: LevelTitlesAdmin = {
  titles: [
    { levelFrom: 1, name: { ar: "رحّالة", en: "Traveler" } },
    { levelFrom: 2, name: { ar: "مغامر", en: "Adventurer" } },
  ],
  revertible: false,
};
const stored = { table, set };
const typed = { rows: xpDraftOf(table), titles: levelTitlesDraftOf(set) };

/** What a change says, as it reads from start to end: "Level 3 · Horizon frame → Gem collector | Nobody …". */
const said = (all: readonly Becoming[]): readonly string[] =>
  all.map(({ what, steps, reach }) => {
    const lines = steps.map(({ from, to }) => (from === undefined ? to : `${from} → ${to}`));
    return `${what === undefined ? "" : `${what} · `}${lines.join(", ")} | ${reach ?? ""}`;
  });

const levels = (change: Partial<typeof typed>, language: "ar" | "en" = "en") =>
  levelsBecoming(stored, { ...typed, ...change }, items, language);
const rowsWith = (level: number, part: Partial<(typeof typed.rows)[number]>) =>
  typed.rows.map((row) => (row.level === level ? { ...row, ...part } : row));

describe("a name in both languages", () => {
  it("says only what changes, the page's own language first, and nothing for a blank one", () => {
    const from = { ar: "قديم", en: "Old" };
    expect(nameSteps(from, { ar: "جديد", en: "New" }, "ar")).toEqual([
      { from: "قديم", to: "جديد" },
      { from: "Old", to: "New" },
    ]);
    expect(nameSteps(from, { ar: "قديم", en: " Old " }, "en")).toEqual([]);
    expect(nameSteps(from, { ar: " ", en: "" }, "en")).toEqual([]);
  });

  it("says what the players of the other language see when it is written in one only", () => {
    const from = { ar: "قديم", en: "Old" };
    expect(nameSteps(from, { ar: "  ", en: "New" }, "en")).toEqual([
      { from: "Old", to: "New" },
      { from: "قديم", to: "New" },
    ]);
    expect(nameSteps(null, { ar: "", en: "New" }, "en")).toEqual([{ to: "New" }]);
    expect(nameSteps({ ar: "Old", en: "Old" }, { ar: "", en: "Old" }, "ar")).toEqual([]);
  });
});

describe("the levels page", () => {
  it("says nothing while nothing is changed, also when the same number is typed again", () => {
    expect(levels({})).toEqual([]);
    expect(levels({ rows: rowsWith(3, { xpFrom: " 7700 " }) })).toEqual([]);
  });

  it("names a reward that changes, which the server takes only while nobody is there", () => {
    const [change] = levels({ rows: rowsWith(3, { itemId: "gems" }) });
    expect(said([change as Becoming])).toEqual([
      "Level 3 · Horizon frame → Gem collector | Nobody has reached it yet",
    ]);
    expect(change?.at).toBe("level-3");
    expect(said(levels({ rows: rowsWith(3, { itemId: "gems" }) }, "ar"))).toEqual([
      "المستوى 3 · إطار الأفق → جامع الجواهر | لم يبلغه أحد بعد",
    ]);
  });

  it("names a start that moves, which every player follows", () => {
    expect(said(levels({ rows: rowsWith(3, { xpFrom: "8000" }) }))).toEqual([
      "Level 3 · 7,700 XP → 8,000 XP | Every player, when they next open the app",
    ]);
  });

  it("says nothing of what cannot be saved: a start that is no number, a level without a reward", () => {
    expect(levels({ rows: rowsWith(3, { xpFrom: "", itemId: null }) })).toEqual([]);
  });

  it("names a level that is added, as far as it is typed, and one that goes", () => {
    const added = withLevelAdded(typed.rows);
    expect(levels({ rows: added })).toEqual([]);
    const typedIn = added.map((row) =>
      row.level === 4 ? { ...row, xpFrom: "9000", itemId: "gems" } : row,
    );
    expect(said(levels({ rows: typedIn }))).toEqual([
      "Level 4 · 9,000 XP · Gem collector | Every player, when they next open the app",
    ]);
    expect(said(levels({ rows: typed.rows.slice(0, 2) }))).toEqual([
      "Level 3 · Deleted | Nobody has reached it yet",
    ]);
  });

  it("names a title that changes with the levels it stands for, and one that is added or goes", () => {
    const [first, second] = typed.titles as [
      (typeof typed.titles)[number],
      (typeof typed.titles)[number],
    ];
    const none = { levelFrom: "", name: { ar: "", en: "" } };
    const here = "Every player on these levels";
    const renamed = { ...second, name: { ar: "مغامر", en: "Explorer" } };
    expect(said(levels({ titles: [first, renamed] }))).toEqual([
      `Levels 2 to 3 · Adventurer → Explorer | ${here}`,
    ]);
    expect(said(levels({ titles: [first, { ...second, levelFrom: "3" }] }))).toEqual([
      `Adventurer · From level 2 → From level 3 | ${here}`,
    ]);
    expect(said(levels({ titles: [first, none] }))).toEqual([`Adventurer · Deleted | ${here}`]);
    const last = { levelFrom: "3", name: { ar: "أسطورة", en: "Legend" } };
    expect(said(levels({ titles: [first, second, last] }))).toEqual([
      `Legend · From level 3 | ${here}`,
    ]);
    expect(levels({ titles: [first, second, none] })).toEqual([]);
  });
});

const events: AchievementAdmin = {
  id: "events",
  metric: "events",
  bronze: 1,
  silver: 5,
  gold: 15,
  name: { ar: "رحّالة", en: "Wanderer" },
  visualKey: "ach-first-steps",
  position: 1,
  item: { tier: "gold", itemId: "compass" },
  revertible: false,
};

describe("an item", () => {
  const about = { achievements: [events], artName: (key: string) => `Art ${key.slice(-2)}` };
  const saves = (one: ItemAdmin | null, draft: Partial<ItemAdmin>) =>
    said(
      itemBecoming(
        one,
        {
          name: draft.name ?? one?.name ?? { ar: "", en: "" },
          visualKey: draft.visualKey ?? one?.visualKey ?? null,
        },
        about,
        "en",
      ),
    );
  const name = { ar: "إطار الأفق", en: "Skyline" };

  it("says where it is used and that nobody has it yet", () => {
    expect(saves(horizon, { name })).toEqual([
      "Horizon frame → Skyline | Level 3 · Nobody has it yet",
    ]);
    expect(saves(horizon, { visualKey: "frame-07" })).toEqual([
      "Art 01 → Art 07 | Level 3 · Nobody has it yet",
    ]);
    expect(saves(horizon, {})).toEqual([]);
  });

  it("says that the players who have it see the change too", () => {
    const owned = { ...compass, locked: { art: "owned" as const } };
    expect(saves(owned, { name })).toEqual([
      "Compass ring → Skyline, حلقة البوصلة → إطار الأفق | Gold · Wanderer · Also for players who have it",
    ]);
  });

  it("says that nothing gives a new one, or one without a place", () => {
    expect(saves(null, { name })).toEqual(["Skyline, إطار الأفق | Nowhere yet"]);
    expect(saves(gems, { name: { ...gems.name, en: "Gems" } })).toEqual([
      "Gem collector → Gems | Nowhere yet",
    ]);
    expect(givenBy(compass, [], "ar")).toBe("ذهبية · إنجاز");
  });
});

describe("an achievement", () => {
  const draft = achievementDraftOf(events);
  const saves = (part: Partial<typeof draft>, row: AchievementAdmin = events) =>
    said(achievementBecoming(row, { ...achievementDraftOf(row), ...part }, items, "en"));

  it("tells a lower number, which also pays who is there already, from a higher one", () => {
    expect(saves({})).toEqual([]);
    expect(saves({ gold: "12", silver: "6", bronze: "x" })).toEqual([
      "Silver · 5 → 6 | Players who have it keep it",
      "Gold · 15 → 12 | Players already there get it too and keep it",
    ]);
  });

  it("tells whom an item reaches when it is put on a medal, moved or taken away", () => {
    const forGold = "Players with Gold get it too and keep it";
    expect(saves({ itemId: "gems" })).toEqual([`Gold · Compass ring → Gem collector | ${forGold}`]);
    expect(saves({ itemId: "gems" }, { ...events, item: null })).toEqual([
      `Gold · No item → Gem collector | ${forGold}`,
    ]);
    expect(saves({ itemTier: "silver" })).toEqual([
      "Compass ring · Gold → Silver | Players with Silver get it too and keep it",
    ]);
    expect(saves({ itemId: "" })).toEqual(["Gold · Compass ring → No item | Nobody has it yet"]);
    expect(saves({}, { ...events, item: null })).toEqual([]);
  });

  it("names it anew for every player", () => {
    expect(saves({ name: { ar: "جوّال", en: "Rover" } })).toEqual([
      "Wanderer → Rover, رحّالة → جوّال | Every player",
    ]);
  });
});

const body = (quests: number, rewards: number) => ({
  categories: [{ quests: Array.from({ length: quests }, () => ({})) }],
  rewards: Array.from({ length: rewards }, () => ({})),
});

describe("an event template", () => {
  const festival: TemplateAdmin = {
    key: "festival",
    name: { ar: "مهرجان", en: "Festival" },
    description: { ar: "وصف", en: "Text" },
    position: 1,
    updatedAt: "2026-12-20T09:00:00Z",
    enabled: true,
    body: body(12, 5),
    revertible: false,
  };
  const saves = (part: Partial<ReturnType<typeof templateDraftOf>>) =>
    said(templateBecoming(festival, { ...templateDraftOf(festival), ...part }, "en"));

  it("reaches new events only, whatever changes in it", () => {
    expect(saves({})).toEqual([]);
    expect(saves({ name: { ar: "مهرجان", en: "Fair" }, enabled: false })).toEqual([
      "Festival → Fair | New events only",
      "Offered to organizers → Switched off | New events only",
    ]);
    expect(saves({ description: { ar: "وصف", en: "Other" } })).toEqual([
      "Description · Changed | New events only",
    ]);
  });

  it("says how many quests and rewards it brings, or only that its setup changed", () => {
    expect(saves({ body: bodyText(body(14, 5)) })).toEqual(["Quests: 12 → 14 | New events only"]);
    expect(saves({ body: bodyText({ ...body(12, 5), config: {} }) })).toEqual([
      "Setup (JSON) · Changed | New events only",
    ]);
    expect(saves({ body: "{" })).toEqual([]);
  });

  it("names a new one, and that nobody is offered it as long as it is switched off", () => {
    const made = { ...newTemplateDraft(festival), name: { ar: "", en: "Fair" } };
    expect(said(templateBecoming(null, made, "en"))).toEqual(["Fair | Switched off"]);
    const on = { ...made, enabled: true };
    expect(said(templateBecoming(null, on, "en"))).toEqual(["Fair | New events only"]);
  });
});
