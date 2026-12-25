import type { ItemAdmin, XpTableAdmin } from "@questify/shared";
import { describe, expect, it } from "vitest";
import type { LevelTitleDraft } from "#src/lib/console-catalog.ts";
import {
  begunRows,
  canRemoveTop,
  checkNewItem,
  checkXpTable,
  isBusy,
  isItemDirty,
  isXpTableDirty,
  itemDraftOf,
  itemHolds,
  itemsInOrder,
  newItemDraft,
  readItems,
  readPreview,
  readSavedItem,
  readXpTable,
  rewardChoices,
  rowsOver,
  sentTitles,
  tableHolds,
  titleGroups,
  titleOf,
  titlesOver,
  withKind,
  withLevelAdded,
  wrongTitles,
  xpDraftOf,
  xpLoweringOf,
} from "#src/lib/console-catalog-xp.ts";

const TABLE: XpTableAdmin = {
  levels: [
    { level: 1, xpFrom: 0, itemId: null, reached: false },
    { level: 2, xpFrom: 200, itemId: "level-2", reached: true },
    { level: 3, xpFrom: 500, itemId: "level-3", reached: false },
  ],
  revertible: false,
};
const item = (id: string, source: ItemAdmin["source"]): ItemAdmin => ({
  id,
  kind: "frame",
  name: { ar: "إطار", en: "Frame" },
  visualKey: "frame-01",
  source,
  locked: { art: null },
  revertible: false,
});

describe("the XP table editor (T-709d)", () => {
  it("reads the table, the preview and a lowering refusal, and nothing else", () => {
    expect(readXpTable(TABLE)).toEqual(TABLE);
    expect(readXpTable({ levels: "x" })).toBeUndefined();
    expect(readPreview({ up: 1, down: 0, levels: 1 })).toMatchObject({
      up: 1,
    });
    expect(readPreview({ up: -1 })).toBeUndefined();
    expect(xpLoweringOf({ code: "confirmation_required", details: { levels: [3] } })).toEqual({
      levels: [3],
    });
    expect(xpLoweringOf({ code: "confirmation_required", details: { tiers: {} } })).toBeUndefined();
    expect(xpLoweringOf({ code: "stale" })).toBeUndefined();
    expect(xpLoweringOf(null)).toBeUndefined();
  });

  it("checks the typed table against the shared schema and knows when it changed", () => {
    const rows = xpDraftOf(TABLE);
    expect(checkXpTable(rows).ok).toBe(true);
    expect(isXpTableDirty(TABLE, rows)).toBe(false);
    const lowered = rows.map((row) => (row.level === 3 ? { ...row, xpFrom: " 300 " } : row));
    expect(isXpTableDirty(TABLE, lowered)).toBe(true);
    const falling = rows.map((row) => (row.level === 3 ? { ...row, xpFrom: "150" } : row));
    const refused = checkXpTable(falling);
    expect(refused.ok).toBe(false);
    expect(refused.ok ? [] : [...refused.fields]).toContain("levels.2.xpFrom");
    const added = withLevelAdded(rows);
    expect(added.at(-1)).toEqual({ level: 4, xpFrom: "", itemId: null, reached: false });
    expect(checkXpTable(added).ok).toBe(false);
  });

  it("takes levels that were added and left empty as not there", () => {
    const rows = xpDraftOf(TABLE);
    expect(begunRows(rows)).toEqual(rows);
    expect(begunRows(withLevelAdded(withLevelAdded(rows)))).toEqual(rows);
    const started = withLevelAdded(rows).map((row) =>
      row.level === 4 ? { ...row, itemId: "loose" } : row,
    );
    expect(begunRows(started)).toEqual(started);
    expect(begunRows([])).toEqual([]);
  });

  it("removes only an unreached top level, and never below two levels", () => {
    const rows = xpDraftOf(TABLE);
    expect(canRemoveTop(rows)).toBe(true);
    expect(canRemoveTop(rows.slice(0, 2))).toBe(false);
    expect(canRemoveTop([...rows, { level: 4, xpFrom: "900", itemId: "x", reached: true }])).toBe(
      false,
    );
  });

  it("offers a level its own item and every free one, never an achievement's or another level's", () => {
    const items = [
      item("level-2", { level: 2 }),
      item("level-3", { level: 3 }),
      item("loose", null),
      item("earned-ring", { achievement: { id: "top-ten", tier: "gold" } }),
    ];
    const rows = xpDraftOf(TABLE);
    expect(rewardChoices(items, rows, "level-3").map((one) => one.id)).toEqual([
      "level-3",
      "loose",
    ]);
    const freed = rows.map((row) => (row.level === 3 ? { ...row, itemId: "loose" } : row));
    expect(rewardChoices(items, freed, "loose").map((one) => one.id)).toEqual(["level-3", "loose"]);
  });

  it("tells a busy answer from any other", () => {
    expect(isBusy(503, {})).toBe(true);
    expect(isBusy(undefined, { code: "busy" })).toBe(true);
    expect(isBusy(409, { code: "stale" })).toBe(false);
  });
});

const named = (id: string, en: string, source: ItemAdmin["source"]): ItemAdmin => ({
  ...item(id, source),
  name: { ar: "عنصر", en },
});

const titled = (levelFrom: string, name: string): LevelTitleDraft => ({
  levelFrom,
  name: name === "" ? { ar: "", en: "" } : { ar: "لقب", en: name },
});

describe("the titles over the levels", () => {
  const rows = xpDraftOf(TABLE);
  const seen = (titles: readonly LevelTitleDraft[]) =>
    titleGroups(rows, titles).map((group) => [
      group.at,
      group.title?.name.en,
      group.levels.map(({ level }) => level),
    ]);

  it("puts every level under its title, in the order players climb them", () => {
    expect(seen([titled("3", "Pathfinder"), titled("1", "Explorer")])).toEqual([
      [1, "Explorer", [1, 2]],
      [0, "Pathfinder", [3]],
    ]);
  });

  it("keeps a title in sight that names no level: one past the last, and one without a level yet", () => {
    expect(
      seen([titled("1", "Explorer"), titled("", "Pathfinder"), titled("9", "Legend")]),
    ).toEqual([
      [0, "Explorer", [1, 2, 3]],
      [2, "Legend", []],
      [1, "Pathfinder", []],
    ]);
  });

  it("shows levels before the first title without one, and an empty title not at all", () => {
    expect(seen([titled("2", "Pathfinder"), titled("", "")])).toEqual([
      [null, undefined, [1]],
      [0, "Pathfinder", [2, 3]],
    ]);
    expect(seen([])).toEqual([[null, undefined, [1, 2, 3]]]);
  });

  it("sends the titles without the empty ones, and names the one of a level", () => {
    const titles = [titled("3", "Pathfinder"), titled("", ""), titled("1", "Explorer")];
    expect(sentTitles(titles)).toEqual([titles[0], titles[2]]);
    expect(titleOf(titles, 2)?.name.en).toBe("Explorer");
    expect(titleOf(titles, 3)?.name.en).toBe("Pathfinder");
    expect(titleOf([titled("4", "Pathfinder")], 3)).toBeUndefined();
  });

  it("says what is wrong by the title's place, not by its place among those that are sent", () => {
    const right = titled("1", "Explorer");
    expect([...wrongTitles([right, titled("", ""), titled("3", "Pathfinder")])]).toEqual([]);
    expect([...wrongTitles([right, titled("", ""), titled("", "Pathfinder")])]).toEqual([
      "2.levelFrom",
    ]);
    expect([
      ...wrongTitles([right, { levelFrom: "3", name: { ar: "مستكشف", en: "Path\u202efinder" } }]),
    ]).toEqual(["1.name.en"]);
    expect([
      ...wrongTitles([right, { levelFrom: "3", name: { ar: "", en: "Pathfinder" } }]),
    ]).toEqual([]);
  });

  it("asks for all of an empty title only while that one is open", () => {
    const titles = [titled("1", "Explorer"), titled("", ""), titled("", "")];
    expect([...wrongTitles(titles)]).toEqual([]);
    expect([...wrongTitles(titles, 2)].toSorted()).toEqual([
      "2.levelFrom",
      "2.name.ar",
      "2.name.en",
    ]);
    expect([...wrongTitles(titles, 0)]).toEqual([]);
  });

  it("puts a level that is missing or taken twice on the title that can put it right", () => {
    expect([...wrongTitles([titled("2", "Pathfinder"), titled("3", "Legend")])]).toEqual([
      "0.levelFrom",
    ]);
    expect([
      ...wrongTitles([titled("1", "Explorer"), titled("3", "Pathfinder"), titled("3", "Legend")]),
    ]).toEqual(["2.levelFrom"]);
  });
});

describe("the items editor (T-709d)", () => {
  it("reads the list", () => {
    const list = [item("loose", null), item("level-2", { level: 2 })];
    expect(readItems({ items: list })).toEqual(list);
    expect(readItems({ items: [{ id: 1 }] })).toBeUndefined();
  });

  it("lists what levels give by level, then what achievements give, then the rest", () => {
    const items = [
      named("loose", "Amber frame", null),
      named("earned", "Zenith ring", { achievement: { id: "top-ten", tier: "gold" } }),
      named("level-10", "Desert frame", { level: 10 }),
      named("other", "Bronze frame", null),
      named("level-9", "Sand cat", { level: 9 }),
    ];
    expect(itemsInOrder(items).map(({ id }) => id)).toEqual([
      "level-9",
      "level-10",
      "earned",
      "loose",
      "other",
    ]);
  });

  it("knows when an item's names or art changed", () => {
    const one = item("a", null);
    const draft = itemDraftOf(one);
    expect(isItemDirty(one, draft)).toBe(false);
    expect(isItemDirty(one, { ...draft, name: { ...draft.name, en: "Frame " } })).toBe(false);
    expect(isItemDirty(one, { ...draft, visualKey: "frame-02" })).toBe(true);
  });

  it("checks a new item: the art of its kind, never a souvenir- id", () => {
    const base = {
      ...newItemDraft(),
      id: "dawn-frame",
      name: { ar: "إطار الفجر", en: "Dawn frame" },
    };
    expect(checkNewItem(base)).toMatchObject({ ok: true, doc: { visualKey: "frame-01" } });
    expect(checkNewItem({ ...base, id: "souvenir-x" }).ok).toBe(false);
    const title = withKind(base, "title");
    expect(title.visualKey).toBeNull();
    expect(checkNewItem(title).ok).toBe(true);
    expect(checkNewItem({ ...title, visualKey: "frame-01" }).ok).toBe(false);
    expect(withKind(base, "character").visualKey).toBe("chest");
  });
});

describe("the levels as typed, over a table that somebody else has saved meanwhile", () => {
  const from = xpDraftOf(TABLE);
  const top = { level: 4, xpFrom: 900, itemId: "level-4", reached: false };
  const with4 = xpDraftOf({ ...TABLE, levels: [...TABLE.levels, top] });
  const moved = from.map((row) => (row.level === 2 ? { ...row, xpFrom: "250" } : row));
  const typedIn3 = from.map((row) => (row.level === 3 ? { ...row, xpFrom: "600" } : row));
  const shown = (to: typeof from, saved: typeof from) =>
    rowsOver({ from, to }, saved).map(
      ({ level, xpFrom, itemId }) => `${level} ${xpFrom} ${itemId}`,
    );

  it("is what was typed as long as nobody else has saved anything", () => {
    const longer = withLevelAdded(typedIn3);
    for (const to of [from, typedIn3, from.slice(0, 2), longer]) {
      expect(rowsOver({ from, to }, from)).toEqual(to);
    }
  });

  it("keeps the typed level and takes the other ones as they are by now", () => {
    expect(shown(typedIn3, moved)).toEqual(["1 0 null", "2 250 level-2", "3 600 level-3"]);
    expect(shown(typedIn3, with4).at(-1)).toBe("4 900 level-4");
  });

  it("puts a level that was added over the one another has added in its place", () => {
    const added = [...from, { level: 4, xpFrom: "800", itemId: null, reached: false }];
    expect(shown(added, with4)).toEqual([
      "1 0 null",
      "2 200 level-2",
      "3 500 level-3",
      "4 800 level-4",
    ]);
    expect(shown(added, moved).slice(1)).toEqual(["2 250 level-2", "3 500 level-3", "4 800 null"]);
  });

  it("leaves out a level that was taken away, but none that another has put on top since", () => {
    expect(shown(from.slice(0, 2), moved)).toEqual(["1 0 null", "2 250 level-2"]);
    expect(shown(from.slice(0, 2), with4)).toHaveLength(4);
  });

  it("lets go of a level that is gone there, unless something was typed in it", () => {
    expect(shown(moved, from.slice(0, 2))).toEqual(["1 0 null", "2 250 level-2"]);
    expect(shown(typedIn3, from.slice(0, 2)).at(-1)).toBe("3 600 level-3");
  });

  it("tells another table from one whose levels have only been reached since", () => {
    const reached = { ...TABLE, levels: TABLE.levels.map((row) => ({ ...row, reached: true })) };
    expect(tableHolds(reached)).toEqual(tableHolds(TABLE));
  });
});

describe("the titles as typed, over titles that somebody else has saved meanwhile", () => {
  const from = [titled("1", "Explorer"), titled("3", "Pathfinder"), titled("6", "Legend")];
  const renamed = from.with(1, titled("3", "Scout"));
  const shown = (to: typeof from, saved: typeof from) =>
    titlesOver({ from, to }, saved).map(({ levelFrom, name }) => `${levelFrom} ${name.en}`);

  it("is what was typed as long as nobody else has saved anything, also with empty places", () => {
    const added = [...from, titled("", "")];
    for (const to of [from, renamed, from.with(1, titled("", "")), added]) {
      expect(titlesOver({ from, to }, from)).toEqual(to);
    }
  });

  it("knows a title by the level it began at, also when another stands before it now", () => {
    const saved = [titled("1", "Explorer"), titled("2", "Walker"), titled("3", "Pathfinder")];
    expect(shown(renamed, saved)).toEqual(["1 Explorer", "2 Walker", "3 Scout"]);
  });

  it("keeps the typed name with the level another has given it, field by field", () => {
    const later = from.with(1, titled("4", "Pathfinder"));
    expect(shown(later, from.with(1, titled("3", "Finder")))[1]).toBe("4 Finder");
  });

  it("keeps an added title after the saved ones, and one that is gone there but was changed here", () => {
    const more = [...from, titled("9", "Myth")];
    expect(shown(more, [...from, titled("8", "Hero")])).toEqual([
      "1 Explorer",
      "3 Pathfinder",
      "6 Legend",
      "8 Hero",
      "9 Myth",
    ]);
    expect(shown(renamed, [titled("1", "Explorer")])).toEqual(["1 Explorer", "3 Scout"]);
    expect(shown(from.with(0, titled("1", "Roamer")), [titled("1", "Explorer")])).toEqual([
      "1 Roamer",
    ]);
  });

  it("leaves a title that was taken away empty in its place", () => {
    const without = from.with(1, titled("", ""));
    expect(shown(without, from.with(0, titled("1", "Roamer")))).toEqual([
      "1 Roamer",
      " ",
      "6 Legend",
    ]);
    expect(shown(without, [titled("1", "Explorer")])).toEqual(["1 Explorer"]);
  });
});

describe("an item as it is sent and as it is there", () => {
  it("holds the same in both, and what a change answers with is read as a list of one", () => {
    const frame = named("dawn", "Dawn", null);
    const { id, kind, name, visualKey } = frame;
    const asSent = checkNewItem({ id, kind, name: { ...name, ar: " عنصر " }, visualKey });
    expect(asSent.ok && itemHolds(asSent.doc)).toEqual(itemHolds(frame));
    expect(readSavedItem({ item: frame })).toEqual([frame]);
    expect(readSavedItem({ items: [frame] })).toBeUndefined();
  });
});
