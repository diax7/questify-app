import {
  asWritten,
  XP_AMOUNTS,
  achievementAdminAnswerSchema,
  achievementDocSchema,
  achievementsAdminListSchema,
  amountsAdminSchema,
  amountsDocSchema,
  loweredTiersSchema,
  levelTitlesAdminSchema,
  levelTitlesDocSchema,
  templateAdminAnswerSchema,
  templateBodyIssues,
  templateDocSchema,
  templatesAdminListSchema,
  type AchievementAdmin,
  type AchievementItem,
  type AmountGroup,
  type AmountsAdmin,
  type AmountsDoc,
  type ItemAdmin,
  type LoweredTiers,
  type MessageKey,
  type LevelTitlesAdmin,
  type TemplateDoc,
  type TemplateAdmin,
} from "@questify/shared";
import { sameValue } from "#src/lib/laid-over.ts";

/** The console's catalog editors (T-709b to T-709d, FR-1403); the XP table and items are in console-catalog-xp. */
export const CATALOG_API = "/v1/admin/catalog";
export const TEMPLATES_API = `${CATALOG_API}/templates`;
export const ACHIEVEMENTS_API = `${CATALOG_API}/achievements`;
export const LEVEL_TITLES_API = `${CATALOG_API}/level-titles`;
export const AMOUNTS_API = `${CATALOG_API}/amounts`;

export const CATALOG_TABS = ["achievements", "levels", "items", "templates", "amounts"] as const;
export type CatalogTab = (typeof CATALOG_TABS)[number];

/** What each tab is called, also over what a search finds in it. */
export const CATALOG_LABEL = {
  achievements: "console.catalog.tab.achievements",
  levels: "hq.catalog.levels",
  items: "console.catalog.tab.items",
  templates: "console.catalog.tab.templates",
  amounts: "hq.catalog.awards",
} as const satisfies Readonly<Record<CatalogTab, MessageKey>>;

/** The API path of one row of a catalog; every id is checked by the API's own pattern, and escaped all the same. */
export const rowPath = (base: string, id: string): string => `${base}/${encodeURIComponent(id)}`;
/** The API path that puts back what a row held before its latest change. */
export const revertPath = (base: string): string => `${base}/revert`;

/** Each reader answers undefined when the body is not the expected shape, so a changed API shows the error state. */
export function readTemplates(body: unknown): TemplateAdmin[] | undefined {
  const parsed = templatesAdminListSchema.safeParse(body);
  return parsed.success ? parsed.data.templates : undefined;
}
export function readAchievements(body: unknown): AchievementAdmin[] | undefined {
  const parsed = achievementsAdminListSchema.safeParse(body);
  return parsed.success ? parsed.data.achievements : undefined;
}
/** The row that a change answers with, as a list of one. */
export function readSavedTemplate(body: unknown): TemplateAdmin[] | undefined {
  const parsed = templateAdminAnswerSchema.safeParse(body);
  return parsed.success ? [parsed.data.template] : undefined;
}
export function readSavedAchievement(body: unknown): AchievementAdmin[] | undefined {
  const parsed = achievementAdminAnswerSchema.safeParse(body);
  return parsed.success ? [parsed.data.achievement] : undefined;
}
export function readLevelTitles(body: unknown): LevelTitlesAdmin | undefined {
  const parsed = levelTitlesAdminSchema.safeParse(body);
  return parsed.success ? parsed.data : undefined;
}
export function readAmounts(body: unknown): AmountsAdmin | undefined {
  const parsed = amountsAdminSchema.safeParse(body);
  return parsed.success ? parsed.data : undefined;
}

/**
 * What a lowering would pay per lowered tier, when the API refused it for want of a confirmation (409
 * `confirmation_required`), or undefined for any other answer.
 */
export function loweredTiersOf(body: unknown): LoweredTiers | undefined {
  const answer = body as { code?: unknown; details?: { tiers?: unknown } } | null | undefined;
  if (answer?.code !== "confirmation_required") {
    return undefined;
  }
  const parsed = loweredTiersSchema.safeParse(answer.details?.tiers);
  return parsed.success ? parsed.data : undefined;
}

/** The result of checking what an admin typed: the document to send, or the fields that are wrong. */
export type Checked<Doc> =
  | Readonly<{ ok: true; doc: Doc }>
  | Readonly<{ ok: false; fields: ReadonlySet<string>; messages: readonly string[] }>;

type Schema<Doc> = Readonly<{
  safeParse: (
    input: unknown,
  ) => { success: true; data: Doc } | { success: false; error: { issues: readonly Issue[] } };
}>;
type Issue = Readonly<{ path: readonly PropertyKey[]; message: string }>;

export function checked<Doc>(schema: Schema<Doc>, input: unknown): Checked<Doc> {
  const parsed = schema.safeParse(input);
  if (parsed.success) {
    return { ok: true, doc: parsed.data };
  }
  return {
    ok: false,
    fields: new Set(parsed.error.issues.map((issue) => issue.path.map(String).join("."))),
    messages: parsed.error.issues.map(
      (issue) => `${issue.path.map(String).join(".") || "body"}: ${issue.message}`,
    ),
  };
}

/**
 * The key of something new, made from its English name: nobody types one or sees one. It is never a key that is taken,
 * since a save under that one would replace what stands there.
 */
export function freshKey(
  name: string,
  taken: readonly string[],
  { spare, join }: Readonly<{ spare: string; join: "_" | "-" }>,
): string {
  const words = name.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
  const plain = (words.match(/[a-z0-9]+/g) ?? []).join(join).replace(/^[^a-z]+/, "");
  // An id that starts like this belongs to an organizer's souvenir.
  const own = plain.length < 2 || plain.startsWith("souvenir") ? `${spare}${join}${plain}` : plain;
  const base = own.slice(0, 24).replace(/[_-]+$/, "");
  let key = base;
  for (let next = 2; taken.includes(key); next += 1) {
    key = `${base}${join}${next}`;
  }
  return key;
}

/** Something new as it is sent, or a row as it is there: its key and what it holds. */
export type Keyed = Readonly<{ key: string; holds: unknown }>;

/**
 * The key of something new among what is there. What was `sent` before and stands there exactly so is the same thing, whose
 * answer was lost on the way: it keeps its key, so that pressing again makes no second one.
 */
export function newKeyAmong(
  there: readonly Keyed[],
  sent: Keyed | null,
  fresh: (taken: readonly string[]) => string,
): string {
  const arrived = sent !== null && there.some((one) => sameValue(one, sent));
  return arrived ? sent.key : fresh(there.map(({ key }) => key));
}

/** Whole numbers only: "12" is 12, "1.5", "" and "1e3" are not numbers the API takes. */
export const wholeNumber = (text: string): number =>
  /^\d{1,9}$/.test(text.trim()) ? Number(text) : NaN;

// ---------------------------------------------------------------- event templates

export type Pair = Readonly<{ ar: string; en: string }>;

/** Whether a typed text is the stored one: the language that is not written holds the other's words (ADR-898). */
export const sameTexts = (typed: Pair, stored: Pair): boolean => {
  const { ar, en } = asWritten(stored);
  return typed.ar.trim() === ar && typed.en.trim() === en;
};

/** What the boxes of a template hold while an admin types. The setup is JSON text. */
export type TemplateDraft = Readonly<{
  name: Pair;
  description: Pair;
  enabled: boolean;
  body: string;
}>;

export const bodyText = (body: unknown): string => JSON.stringify(body, null, 2);

export const templateDraftOf = (row: TemplateAdmin): TemplateDraft => ({
  name: asWritten(row.name),
  description: asWritten(row.description),
  enabled: row.enabled,
  body: bodyText(row.body),
});

/** The draft of a template that does not exist yet: switched off, with the setup of another. */
export const newTemplateDraft = (from: TemplateAdmin | undefined): TemplateDraft => ({
  name: { ar: "", en: "" },
  description: { ar: "", en: "" },
  enabled: false,
  body: from === undefined ? "{}" : bodyText(from.body),
});

/** What a template holds, of a row or of a document that is sent: its place, its picture and its stamp are the server's. */
export const templateHolds = ({
  name,
  description,
  enabled,
  body,
}: Pick<TemplateAdmin, "name" | "description" | "enabled"> & Readonly<{ body: unknown }>) => ({
  name: asWritten(name),
  description: asWritten(description),
  enabled,
  body,
});

/** Whether somebody has written in the setup of a new template: none of the others has it like that. */
export const isOwnSetup = (rows: readonly TemplateAdmin[], body: string): boolean =>
  ![newTemplateDraft(undefined).body, ...rows.map((row) => bodyText(row.body))].includes(
    body.trim(),
  );

/** The JSON of the setup box, or undefined when it is not JSON. */
export function parseBody(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/** The edit document for a template draft, or the fields and lines that stop the save. */
export function checkTemplate(draft: TemplateDraft): Checked<TemplateDoc> {
  const body = parseBody(draft.body);
  if (body === undefined) {
    return { ok: false, fields: new Set(["body"]), messages: ["body: not valid JSON"] };
  }
  return checked(templateDocSchema, {
    name: draft.name,
    description: draft.description,
    enabled: draft.enabled,
    body,
  });
}

/** The lines that say why a stored setup is not valid, for a template an admin has to fix. */
export const storedBodyIssues = (row: TemplateAdmin): string[] => templateBodyIssues(row.body);

/** Whether the draft differs from the stored template. */
export const isTemplateDirty = (row: TemplateAdmin, draft: TemplateDraft): boolean => {
  const stored = templateDraftOf(row);
  return (
    !sameTexts(draft.name, row.name) ||
    !sameTexts(draft.description, row.description) ||
    draft.enabled !== stored.enabled ||
    draft.body.trim() !== stored.body
  );
};

/** What a template brings, or undefined when its setup does not have the expected shape. */
export function templateCounts(
  body: unknown,
): Readonly<{ quests: number; rewards: number }> | undefined {
  const { categories, rewards } = (body ?? {}) as { categories?: unknown; rewards?: unknown };
  if (!Array.isArray(categories) || !Array.isArray(rewards)) {
    return undefined;
  }
  const quests = categories.reduce<number>((sum, category: unknown) => {
    const list = (category as { quests?: unknown } | null)?.quests;
    return sum + (Array.isArray(list) ? list.length : 0);
  }, 0);
  return { quests, rewards: rewards.length };
}

// ---------------------------------------------------------------- achievements

export const TIERS = ["bronze", "silver", "gold"] as const;
type Tier = (typeof TIERS)[number];

/**
 * An achievement's name, its three tier thresholds and the item it unlocks, as typed (T-709c, T-404d). `itemId` is empty
 * for no item; `itemTier` is the tier that gives it (gold until one is chosen).
 */
export type AchievementDraft = Readonly<
  { name: Pair; itemId: string; itemTier: Tier } & Record<Tier, string>
>;

export const achievementDraftOf = (row: AchievementAdmin): AchievementDraft => ({
  name: asWritten(row.name),
  bronze: String(row.bronze),
  silver: String(row.silver),
  gold: String(row.gold),
  itemId: row.item?.itemId ?? "",
  itemTier: row.item?.tier ?? "gold",
});

/**
 * The `item` part of a save, only when the draft changes it (T-404c: left out, the API keeps the item): `null` removes
 * it, a pair sets or moves it.
 */
function itemChange(
  row: AchievementAdmin,
  draft: AchievementDraft,
): { item?: AchievementItem | null } {
  const stored = row.item;
  if (draft.itemId === "") {
    return stored === null ? {} : { item: null };
  }
  const same = stored?.itemId === draft.itemId && stored.tier === draft.itemTier;
  return same ? {} : { item: { tier: draft.itemTier, itemId: draft.itemId } };
}

/** Everything that is wrong at once, also about a name in neither language and numbers that do not rise. */
export function checkAchievement(row: AchievementAdmin, draft: AchievementDraft) {
  return checked(achievementDocSchema, {
    name: draft.name,
    bronze: wholeNumber(draft.bronze),
    silver: wholeNumber(draft.silver),
    gold: wholeNumber(draft.gold),
    ...itemChange(row, draft),
  });
}

export const isAchievementDirty = (row: AchievementAdmin, draft: AchievementDraft): boolean =>
  !sameTexts(draft.name, row.name) ||
  TIERS.some((tier) => draft[tier].trim() !== String(row[tier])) ||
  Object.keys(itemChange(row, draft)).length > 0;

/**
 * The items an achievement's "Unlocks" picker offers: the one it holds and every item with no source. A level's item,
 * or another achievement's, is refused by the database all the same (`item_has_source`).
 */
export function unlockChoices(items: readonly ItemAdmin[], achievementId: string): ItemAdmin[] {
  return items.filter(
    (item) =>
      item.source === null ||
      ("achievement" in item.source && item.source.achievement.id === achievementId),
  );
}

// ---------------------------------------------------------------- the amounts

type Fields<Names extends readonly string[]> = Readonly<Record<Names[number], string>>;

/** The XP amounts as typed (T-709c, T-404c). */
export type AmountsDraft = Readonly<{
  xp: Fields<typeof XP_AMOUNTS>;
}>;

const textOf = <Names extends readonly string[]>(
  names: Names,
  values: Readonly<Record<string, number>>,
): Fields<Names> =>
  Object.fromEntries(names.map((name) => [name, String(values[name])])) as Fields<Names>;
const numbersOf = (values: Readonly<Record<string, string>>): Record<string, number> =>
  Object.fromEntries(Object.entries(values).map(([name, text]) => [name, wholeNumber(text)]));

export const amountsDraftOf = (row: AmountsAdmin): AmountsDraft => ({
  xp: textOf(XP_AMOUNTS, row.xp),
});

export const checkAmounts = (draft: AmountsDraft) =>
  checked(amountsDocSchema, { xp: numbersOf(draft.xp) });

/** The words of one amount; every amount has them (console-catalog.test). */
export const amountLabel = (group: AmountGroup, field: string): MessageKey =>
  `console.catalog.amounts.${group}.${field}` as MessageKey;

/** One amount the save changes, for the confirmation's lines. */
export type AmountChange = Readonly<{
  group: AmountGroup;
  field: string;
  from: number;
  to: number;
}>;

/** Every amount the document changes from the stored ones, XP first, each group in its own order. */
export function amountChanges(row: AmountsAdmin, doc: AmountsDoc): AmountChange[] {
  const of = (group: AmountGroup, names: readonly string[]): AmountChange[] =>
    names
      .map((field) => ({
        group,
        field,
        from: (row[group] as Readonly<Record<string, number>>)[field] ?? 0,
        to: (doc[group] as Readonly<Record<string, number>>)[field] ?? 0,
      }))
      .filter((change) => change.from !== change.to);
  return of("xp", XP_AMOUNTS);
}

/** Every amount a revert would change: the ones the API says it puts back, against the ones in force (none when it names none). */
export const revertChanges = (row: AmountsAdmin): AmountChange[] =>
  row.previous === undefined ? [] : amountChanges(row, row.previous);

// ---------------------------------------------------------------- level titles

export type LevelTitleDraft = Readonly<{ levelFrom: string; name: Pair }>;

export const levelTitlesDraftOf = (set: LevelTitlesAdmin): LevelTitleDraft[] =>
  set.titles.map((title) => ({ levelFrom: String(title.levelFrom), name: asWritten(title.name) }));

/** The titles in level order, so the list reads the way players climb it. */
export const byLevel = (titles: readonly LevelTitleDraft[]): LevelTitleDraft[] =>
  titles.toSorted((a, b) => (wholeNumber(a.levelFrom) || 0) - (wholeNumber(b.levelFrom) || 0));

export const checkLevelTitles = (titles: readonly LevelTitleDraft[]) =>
  checked(levelTitlesDocSchema, {
    titles: titles.map((title) => ({
      levelFrom: wholeNumber(title.levelFrom),
      name: title.name,
    })),
  });

export const isLevelTitlesDirty = (
  set: LevelTitlesAdmin,
  titles: readonly LevelTitleDraft[],
): boolean => JSON.stringify(levelTitlesDraftOf(set)) !== JSON.stringify(trimmed(titles));

const trimmed = (titles: readonly LevelTitleDraft[]): LevelTitleDraft[] =>
  titles.map((title) => ({
    levelFrom: title.levelFrom.trim(),
    name: { ar: title.name.ar.trim(), en: title.name.en.trim() },
  }));
