import {
  asWritten,
  formatNumber,
  itemAdminAnswerSchema,
  itemCreateSchema,
  itemDocSchema,
  itemsAdminListSchema,
  visualsOf,
  xpTableAdminSchema,
  xpTableDocSchema,
  xpTableLoweringSchema,
  xpTablePreviewSchema,
  type ItemAdmin,
  type ItemKind,
  type Language,
  type XpTableAdmin,
  type XpTableLowering,
  type XpTablePreview,
} from "@questify/shared";
import {
  CATALOG_API,
  byLevel,
  checkLevelTitles,
  checked,
  sameTexts,
  wholeNumber,
  type LevelTitleDraft,
  type Pair,
} from "#src/lib/console-catalog.ts";
import { translatorFor } from "#src/lib/language.ts";
import { laidOver, sameValue, type Typed } from "#src/lib/laid-over.ts";

/** The XP table with its level rewards, and Questify's items (T-709d, FR-1403, ADR-440, ADR-441). */
export const XP_TABLE_API = `${CATALOG_API}/xp-table`;
export const XP_PREVIEW_API = `${XP_TABLE_API}/preview`;
export const ITEMS_API = `${CATALOG_API}/items`;

export function readXpTable(body: unknown): XpTableAdmin | undefined {
  const parsed = xpTableAdminSchema.safeParse(body);
  return parsed.success ? parsed.data : undefined;
}
export function readItems(body: unknown): ItemAdmin[] | undefined {
  const parsed = itemsAdminListSchema.safeParse(body);
  return parsed.success ? parsed.data.items : undefined;
}
/** The item that a change answers with, as a list of one. */
export function readSavedItem(body: unknown): ItemAdmin[] | undefined {
  const parsed = itemAdminAnswerSchema.safeParse(body);
  return parsed.success ? [parsed.data.item] : undefined;
}
export function readPreview(body: unknown): XpTablePreview | undefined {
  const parsed = xpTablePreviewSchema.safeParse(body);
  return parsed.success ? parsed.data : undefined;
}

/** The levels a refused lowering pays (409 `confirmation_required`), or undefined for any other answer. */
export function xpLoweringOf(body: unknown): XpTableLowering | undefined {
  const answer = body as { code?: unknown; details?: unknown } | null | undefined;
  if (answer?.code !== "confirmation_required") {
    return undefined;
  }
  const parsed = xpTableLoweringSchema.safeParse(answer.details);
  return parsed.success ? parsed.data : undefined;
}

/** Whether a refusal is the API's 503 busy (the save waited its whole lock budget for level-ups in flight). */
export const isBusy = (status: number | undefined, body: unknown): boolean =>
  status === 503 || (body as { code?: unknown } | null | undefined)?.code === "busy";

// ---------------------------------------------------------------- the XP table

/** One level as typed: its start is text until it is checked; `reached` locks its reward and keeps it from removal. */
export type XpRowDraft = Readonly<{
  level: number;
  xpFrom: string;
  itemId: string | null;
  reached: boolean;
}>;

export const xpDraftOf = (table: XpTableAdmin): XpRowDraft[] =>
  table.levels.map((row) => ({
    level: row.level,
    xpFrom: String(row.xpFrom),
    itemId: row.itemId,
    reached: row.reached,
  }));

export const checkXpTable = (rows: readonly XpRowDraft[]) =>
  checked(xpTableDocSchema, {
    levels: rows.map((row) => ({
      level: row.level,
      xpFrom: wholeNumber(row.xpFrom),
      itemId: row.itemId,
    })),
  });

export const isXpTableDirty = (table: XpTableAdmin, rows: readonly XpRowDraft[]): boolean =>
  JSON.stringify(xpDraftOf(table)) !==
  JSON.stringify(rows.map((row) => ({ ...row, xpFrom: row.xpFrom.trim() })));

/** A new top level with no start and no reward yet, for the admin to fill in. */
export const withLevelAdded = (rows: readonly XpRowDraft[]): XpRowDraft[] => [
  ...rows,
  { level: rows.length + 1, xpFrom: "", itemId: null, reached: false },
];

/** The table as far as somebody has begun it: a level that was added and left empty is not there. */
export function begunRows(rows: readonly XpRowDraft[]): readonly XpRowDraft[] {
  const top = rows.at(-1);
  const empty = top !== undefined && top.xpFrom.trim() === "" && top.itemId === null;
  return empty ? begunRows(rows.slice(0, -1)) : rows;
}

/** What the table holds. Whether somebody has reached a level by now is no part of it. */
export const tableHolds = ({ levels }: XpTableAdmin) =>
  levels.map(({ level, xpFrom, itemId }) => ({ level, xpFrom, itemId }));

/**
 * The levels as typed, over a table that somebody else has saved meanwhile (`useDraft`), each by its number. A level that
 * was added stays on top, and one that was taken away stays away, unless the other table ends elsewhere.
 */
export function rowsOver(
  { from, to }: Typed<XpRowDraft[]>,
  saved: readonly XpRowDraft[],
): XpRowDraft[] {
  const rows = saved.map((row, at) => {
    const typed = to[at];
    const was = from[at] ?? { ...row, xpFrom: "", itemId: null };
    return typed === undefined ? row : laidOver({ from: was, to: typed }, row);
  });
  const above = to.slice(saved.length);
  if (above.some((row, at) => !sameValue(row, from[saved.length + at]))) {
    return [...rows, ...above];
  }
  return to.length < from.length && saved.length <= from.length ? rows.slice(0, to.length) : rows;
}

/** A title that was added and left empty. */
export const isEmptyTitle = ({ levelFrom, name }: LevelTitleDraft): boolean =>
  `${levelFrom}${name.ar}${name.en}`.trim() === "";

/**
 * The titles as typed, over titles that somebody else has saved meanwhile, each known by the level it began at. The saved
 * ones keep their places, one that was taken away stays empty in its own; then comes what was added, and a title that was
 * changed here and is gone there.
 */
export function titlesOver(
  { from, to }: Typed<LevelTitleDraft[]>,
  saved: readonly LevelTitleDraft[],
): LevelTitleDraft[] {
  const over = saved.map((title) => {
    const at = from.findIndex(({ levelFrom }) => levelFrom === title.levelFrom);
    const [was, typed] = [from[at], to[at]];
    if (was === undefined || typed === undefined) {
      return title;
    }
    return isEmptyTitle(typed) ? typed : laidOver({ from: was, to: typed }, title);
  });
  const rest = to.filter((title, at) => {
    const was = from[at];
    const gone = saved.every(({ levelFrom }) => levelFrom !== was?.levelFrom);
    return was === undefined || (gone && !isEmptyTitle(title) && !sameValue(was, title));
  });
  return [...over, ...rest];
}

/** The titles as far as somebody has begun them, each with its place in the draft. The `open` one counts while empty too. */
const begunTitles = (titles: readonly LevelTitleDraft[], open?: number) =>
  titles.flatMap((title, at) => (isEmptyTitle(title) && at !== open ? [] : [{ at, title }]));

/** A title and the levels it names. `at` is its place in the draft; there is none where no title begins at level 1. */
export type TitleGroup = Readonly<{
  at: number | null;
  title: LevelTitleDraft | null;
  levels: readonly XpRowDraft[];
}>;

/** The levels under their titles, in the order players climb them. A title that names no level yet stands at the end. */
export function titleGroups(
  rows: readonly XpRowDraft[],
  titles: readonly LevelTitleDraft[],
): readonly TitleGroup[] {
  const begun = begunTitles(titles);
  const inOrder = byLevel(begun.map(({ title }) => title)).filter(
    ({ levelFrom }) => wholeNumber(levelFrom) >= 1,
  );
  const placeOf = (title: LevelTitleDraft) => begun.find((one) => one.title === title)?.at ?? null;
  const groups = inOrder.map((title, index): TitleGroup => {
    const from = wholeNumber(title.levelFrom);
    const next = wholeNumber(inOrder[index + 1]?.levelFrom ?? "") || Infinity;
    return {
      at: placeOf(title),
      title,
      levels: rows.filter(({ level }) => level >= from && level < next),
    };
  });
  const first = wholeNumber(inOrder[0]?.levelFrom ?? "") || Infinity;
  const unnamed = rows.filter(({ level }) => level < first);
  const waiting = begun
    .filter(({ title }) => !inOrder.includes(title))
    .map(({ at, title }): TitleGroup => ({ at, title, levels: [] }));
  return [
    ...(unnamed.length === 0 ? [] : [{ at: null, title: null, levels: unnamed }]),
    ...groups,
    ...waiting,
  ];
}

/** The levels a title names, as one word: "Levels 6 to 10". One that names none yet says where it begins. */
export function spanOf(
  levels: readonly XpRowDraft[],
  title: LevelTitleDraft | null,
  language: Language,
): string {
  const t = translatorFor(language);
  const [first, last] = [levels.at(0)?.level, levels.at(-1)?.level];
  if (first === undefined || last === undefined) {
    return t("console.catalog.levels.range", { level: title?.levelFrom.trim() || "?" });
  }
  return first === last
    ? t("console.catalog.xp.level", { level: formatNumber(first, language) })
    : t("hq.catalog.levels.range", {
        from: formatNumber(first, language),
        to: formatNumber(last, language),
      });
}

/** The titles a save sends: what was added and left empty is left out. */
export const sentTitles = (titles: readonly LevelTitleDraft[]): LevelTitleDraft[] =>
  begunTitles(titles).map(({ title }) => title);

/**
 * What is wrong with the titles, each named by its place in the draft: `3.name.ar`, `3.levelFrom`. When no title begins
 * at level 1, or two begin at one level, that is wrong with the level of every title it could be put right on. An empty one
 * is only wrong while it is `open` in its drawer.
 */
export function wrongTitles(
  titles: readonly LevelTitleDraft[],
  open?: number,
): ReadonlySet<string> {
  const begun = begunTitles(titles, open);
  const answer = checkLevelTitles(begun.map(({ title }) => title));
  if (answer.ok) {
    return new Set();
  }
  const levels = begun.map(({ title }) => wholeNumber(title.levelFrom));
  const twice = begun.filter((_, index) => levels.indexOf(levels[index] ?? 0) !== index);
  const unsettled = answer.fields.has("titles")
    ? twice.length > 0
      ? twice
      : begun.slice(0, 1)
    : [];
  const named = [...answer.fields].flatMap((field) => {
    const [, index, ...rest] = field.split(".");
    const at = begun[Number(index)]?.at;
    return at === undefined ? [] : [[at, ...rest].join(".")];
  });
  return new Set([...named, ...unsettled.map(({ at }) => `${at}.levelFrom`)]);
}

/** The title of a level: the one that begins at it, or the last one before it. */
export const titleOf = (
  titles: readonly LevelTitleDraft[],
  level: number,
): LevelTitleDraft | undefined =>
  byLevel(titles).findLast(({ levelFrom }) => wholeNumber(levelFrom) <= level);

/** The table without its top level; never below two levels, and never a level someone reached. */
export const canRemoveTop = (rows: readonly XpRowDraft[]): boolean =>
  rows.length > 2 && rows.at(-1)?.reached === false;

/**
 * The items a level's picker offers: the one it holds now and every item no level or achievement holds. The
 * database refuses the rest (an item with another source) all the same.
 */
export function rewardChoices(
  items: readonly ItemAdmin[],
  rows: readonly XpRowDraft[],
  current: string | null,
): ItemAdmin[] {
  const held = new Set(rows.flatMap((row) => (row.itemId === null ? [] : [row.itemId])));
  return items.filter(
    (item) =>
      item.id === current ||
      (!held.has(item.id) && (item.source === null || "level" in item.source)),
  );
}

// ---------------------------------------------------------------- items

/** How far down the list an item stands: a level's by its level, then an achievement's, then what nothing gives. */
const placeOf = ({ source }: ItemAdmin): number =>
  source === null ? 1002 : "level" in source ? source.level : 1001;

/** The items in the order players meet them. */
export const itemsInOrder = (items: readonly ItemAdmin[]): readonly ItemAdmin[] =>
  items.toSorted(
    (one, two) => placeOf(one) - placeOf(two) || one.name.en.localeCompare(two.name.en, "en"),
  );

/** What an admin edits of an item: both names, and the art while it is not locked. */
export type ItemDraft = Readonly<{ name: Pair; visualKey: string | null }>;

export const itemDraftOf = (item: ItemAdmin): ItemDraft => ({
  name: asWritten(item.name),
  visualKey: item.visualKey,
});

/** What an item holds, of a row or of a new one that is sent. */
export const itemHolds = ({
  kind,
  name,
  visualKey,
}: Pick<ItemAdmin, "kind" | "name" | "visualKey">) => ({ kind, name: asWritten(name), visualKey });

export const checkItem = (draft: ItemDraft) =>
  checked(itemDocSchema, {
    name: { ar: draft.name.ar.trim(), en: draft.name.en.trim() },
    visualKey: draft.visualKey,
  });

export const isItemDirty = (item: ItemAdmin, draft: ItemDraft): boolean =>
  !sameTexts(draft.name, item.name) || draft.visualKey !== item.visualKey;

/** A new item as typed: optionally on sale, with its price and place as text. */
export type NewItemDraft = Readonly<{
  id: string;
  kind: ItemKind;
  name: Pair;
  visualKey: string | null;
}>;

export const newItemDraft = (): NewItemDraft => ({
  id: "",
  kind: "frame",
  name: { ar: "", en: "" },
  visualKey: "frame-01",
});

/** The draft of another kind, with that kind's first shipped art. */
export const withKind = (draft: NewItemDraft, kind: ItemKind): NewItemDraft => ({
  ...draft,
  kind,
  visualKey: visualsOf(kind)[0] ?? null,
});

export const checkNewItem = (draft: NewItemDraft) =>
  checked(itemCreateSchema, {
    id: draft.id.trim(),
    kind: draft.kind,
    name: { ar: draft.name.ar.trim(), en: draft.name.en.trim() },
    visualKey: draft.visualKey,
  });
