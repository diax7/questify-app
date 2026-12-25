import {
  filledIn,
  formatNumber,
  type AchievementAdmin,
  type ItemAdmin,
  type Language,
  type LevelTitlesAdmin,
  type TemplateAdmin,
  type XpTableAdmin,
} from "@questify/shared";
import {
  TIERS,
  levelTitlesDraftOf,
  parseBody,
  templateCounts,
  templateDraftOf,
  wholeNumber,
  type AchievementDraft,
  type LevelTitleDraft,
  type Pair,
  type TemplateDraft,
} from "#src/lib/console-catalog.ts";
import {
  isEmptyTitle,
  spanOf,
  titleGroups,
  xpDraftOf,
  type XpRowDraft,
} from "#src/lib/console-catalog-xp.ts";
import { textIn } from "#src/lib/console-daily.ts";
import { otherLanguage, translatorFor, type Translate } from "#src/lib/language.ts";

/**
 * What a save in the console is about to do, said over its button: these pages change every phone at once. Whom a change
 * reaches is the server's own rule (migrations 0063, 0124 and 0164), not a wish.
 */

/** A value as it is and as it will be; `from` is left out where there was none. */
export type Step = Readonly<{ from?: string; to: string }>;

/** One thing that changes, and whom that reaches. */
export type Becoming = Readonly<{
  /** The drawer it is changed in, where one save sends what several of them hold. */
  at?: string;
  /** "Level 12", "Gold"; left out where the drawer is about nothing else. */
  what?: string;
  steps: readonly Step[];
  reach?: string;
}>;

type Maybe = Becoming | false | undefined;

/** The changes that are there, each with something to say. */
const only = (all: readonly Maybe[]): readonly Becoming[] =>
  all.filter((one): one is Becoming => one !== false && one !== undefined && one.steps.length > 0);

/**
 * A name in the languages it changes in for players, the page's own first; once when both read the same. A blank one
 * cannot be saved, so it says nothing.
 */
export function nameSteps(from: Pair | null, to: Pair, language: Language): readonly Step[] {
  const [before, after] = [filledIn(from ?? { ar: "", en: "" }), filledIn(to)];
  return [language, otherLanguage(language)]
    .map((code) => ({ was: before[code], will: after[code].trim() }))
    .filter(({ was, will }) => will !== "" && will !== was)
    .filter(
      (step, at, all) =>
        all.findIndex((one) => one.was === step.was && one.will === step.will) === at,
    )
    .map(({ was, will }) => (was === "" ? { to: will } : { from: was, to: will }));
}

// ---------------------------------------------------------------- the levels and their titles

type Speaks = Readonly<{ language: Language; t: Translate }>;

const speaks = (language: Language): Speaks => ({ language, t: translatorFor(language) });

const xpIn = ({ language, t }: Speaks, typed: string): string | undefined => {
  const xp = wholeNumber(typed);
  return Number.isNaN(xp) ? undefined : t("explore.xp", { xp: formatNumber(xp, language) });
};

type RewardOf = (id: string | null) => string | undefined;

/** What one level says of itself: where it starts and what it gives, each only once it can be read. */
type LevelSaid = Readonly<{ start?: string; reward?: string; itemId: string | null }>;

const levelSaid = (words: Speaks, row: XpRowDraft, rewardOf: RewardOf): LevelSaid => {
  const [start, reward] = [xpIn(words, row.xpFrom), rewardOf(row.itemId)];
  return {
    itemId: row.itemId,
    ...(start === undefined ? {} : { start }),
    ...(reward === undefined ? {} : { reward }),
  };
};

function newLevel({ t }: Speaks, { start, reward }: LevelSaid): Maybe {
  const to = [start, reward].filter((part) => part !== undefined).join(" · ");
  return to !== "" && { steps: [{ to }], reach: t("hq.catalog.reach.next") };
}

function newStart({ t }: Speaks, was: LevelSaid, { start }: LevelSaid): Maybe {
  const steps = [{ from: was.start ?? "", to: start ?? "" }];
  return start !== undefined && start !== was.start && { steps, reach: t("hq.catalog.reach.next") };
}

/** A reward can only change while nobody has reached its level. */
function newReward({ t }: Speaks, was: LevelSaid, { itemId, reward }: LevelSaid): Maybe {
  const steps = [{ from: was.reward ?? t("console.catalog.xp.noReward"), to: reward ?? "" }];
  const other = reward !== undefined && itemId !== was.itemId;
  return other && { steps, reach: t("hq.catalog.reach.unreached") };
}

/** One level against the table that is saved: a new one, one that goes, another start or another reward. */
function levelBecoming(
  words: Speaks,
  was: LevelSaid | undefined,
  will: LevelSaid | undefined,
): readonly Becoming[] {
  const { t } = words;
  if (will === undefined) {
    const steps = [{ to: t("hq.catalog.deleted") }];
    return [{ steps, reach: t("hq.catalog.reach.unreached") }];
  }
  return only(
    was === undefined
      ? [newLevel(words, will)]
      : [newStart(words, was, will), newReward(words, was, will)],
  );
}

/** One title against the saved one in its place: a new one, one that goes, another name, or another first level. */
function titleBecoming(
  { language, t }: Speaks,
  at: number,
  span: string,
  { was, title }: Readonly<{ was: LevelTitleDraft | undefined; title: LevelTitleDraft }>,
): readonly Becoming[] {
  const from = ({ levelFrom }: LevelTitleDraft) =>
    t("console.catalog.levels.range", { level: levelFrom.trim() });
  const shared = { at: `title-${at}`, reach: t("hq.catalog.reach.levels") };
  if (isEmptyTitle(title)) {
    const gone = { ...shared, steps: [{ to: t("hq.catalog.deleted") }] };
    return only([was !== undefined && { ...gone, what: textIn(was.name, language) }]);
  }
  const what = textIn(title.name, language);
  const known = !Number.isNaN(wholeNumber(title.levelFrom));
  if (was === undefined) {
    return only([known && { ...shared, what, steps: [{ to: from(title) }] }]);
  }
  return only([
    { ...shared, what: span, steps: nameSteps(was.name, title.name, language) },
    known &&
      title.levelFrom.trim() !== was.levelFrom && {
        ...shared,
        what,
        steps: [{ from: from(was), to: from(title) }],
      },
  ]);
}

/** What saving the levels page does: every level and every title that is not as it was saved. */
export function levelsBecoming(
  stored: Readonly<{ table: XpTableAdmin; set: LevelTitlesAdmin }>,
  typed: Readonly<{ rows: readonly XpRowDraft[]; titles: readonly LevelTitleDraft[] }>,
  items: readonly ItemAdmin[],
  language: Language,
): readonly Becoming[] {
  const words = speaks(language);
  const rewardOf = (id: string | null) => {
    const item = items.find((one) => one.id === id);
    return item === undefined ? undefined : textIn(item.name, language);
  };
  const [rowsWere, titlesWere] = [xpDraftOf(stored.table), levelTitlesDraftOf(stored.set)];
  const levels = rowsWere.length > typed.rows.length ? rowsWere : typed.rows;
  const said = (row: XpRowDraft | undefined) => row && levelSaid(words, row, rewardOf);
  const groups = titleGroups(typed.rows, typed.titles);
  return [
    ...levels.flatMap(({ level }, at) => {
      const what = words.t("console.catalog.xp.level", { level: formatNumber(level, language) });
      const changes = levelBecoming(words, said(rowsWere[at]), said(typed.rows[at]));
      return changes.map((one) => ({ at: `level-${level}`, what, ...one }));
    }),
    ...typed.titles.flatMap((title, at) => {
      const named = groups.find((group) => group.at === at)?.levels ?? [];
      const span = spanOf(named, title, language);
      return titleBecoming(words, at, span, { was: titlesWere[at], title });
    }),
  ];
}

// ---------------------------------------------------------------- the items

/** What gives an item: a level, a medal of an achievement, or nothing yet. */
export function givenBy(
  { source }: Pick<ItemAdmin, "source">,
  achievements: readonly AchievementAdmin[],
  language: Language,
): string {
  const t = translatorFor(language);
  if (source === null) {
    return t("hq.catalog.reach.nowhere");
  }
  if ("level" in source) {
    const level = formatNumber(source.level, language);
    return t("console.catalog.items.source.level", { level });
  }
  const { id, tier } = source.achievement;
  const from = achievements.find((one) => one.id === id);
  const name =
    from === undefined
      ? t("console.catalog.items.source.achievement")
      : textIn(from.name, language);
  return `${t(`console.catalog.achievements.${tier}`)} · ${name}`;
}

/** What saving an item does. Its name changes for the players who have it too; its picture only while nobody has it. */
export function itemBecoming(
  item: ItemAdmin | null,
  draft: Readonly<{ name: Pair; visualKey: string | null }>,
  {
    achievements,
    artName,
  }: Readonly<{ achievements: readonly AchievementAdmin[]; artName: (key: string) => string }>,
  language: Language,
): readonly Becoming[] {
  const t = translatorFor(language);
  if (item === null) {
    const steps = nameSteps(null, draft.name, language);
    return only([{ steps, reach: t("hq.catalog.reach.nowhere") }]);
  }
  const owned = item.locked.art === "owned";
  const who = t(owned ? "hq.catalog.reach.owners" : "hq.catalog.reach.nobody");
  // What nothing gives is nobody's, unless somebody got it earlier.
  const reach =
    item.source === null && !owned
      ? t("hq.catalog.reach.nowhere")
      : `${givenBy(item, achievements, language)} · ${who}`;
  const [art, artWas] = [draft.visualKey, item.visualKey];
  return only([
    { steps: nameSteps(item.name, draft.name, language), reach },
    art !== null &&
      art !== artWas && { steps: [{ from: artName(artWas ?? ""), to: artName(art) }], reach },
  ]);
}

// ---------------------------------------------------------------- the achievements

/**
 * What saving an achievement does. A lower number, or an item on a medal, also reaches the players who are there already,
 * when they next open the app, and nothing takes it back.
 */
export function achievementBecoming(
  row: AchievementAdmin,
  draft: AchievementDraft,
  items: readonly ItemAdmin[],
  language: Language,
): readonly Becoming[] {
  const { t } = speaks(language);
  const tierName = (tier: (typeof TIERS)[number]) => t(`console.catalog.achievements.${tier}`);
  const itemName = (id: string) =>
    textIn(items.find((one) => one.id === id)?.name ?? { ar: "", en: "" }, language);
  const numbers = TIERS.map((tier): Maybe => {
    const will = wholeNumber(draft[tier]);
    const reach = t(will < row[tier] ? "hq.catalog.reach.lower" : "hq.catalog.reach.higher");
    const step = { from: formatNumber(row[tier], language), to: formatNumber(will, language) };
    return (
      !Number.isNaN(will) && will !== row[tier] && { what: tierName(tier), steps: [step], reach }
    );
  });
  return only([
    ...numbers,
    unlockBecoming(row, draft, { t, tierName, itemName }),
    { steps: nameSteps(row.name, draft.name, language), reach: t("hq.catalog.reach.all") },
  ]);
}

function unlockBecoming(
  { item }: AchievementAdmin,
  { itemId, itemTier }: AchievementDraft,
  {
    t,
    tierName,
    itemName,
  }: Readonly<{
    t: Translate;
    tierName: (tier: (typeof TIERS)[number]) => string;
    itemName: (id: string) => string;
  }>,
): Maybe {
  const none = t("console.catalog.achievements.noItem");
  if (itemId === "") {
    // The server keeps an item that somebody got from it.
    return (
      item !== null && {
        what: tierName(item.tier),
        steps: [{ from: itemName(item.itemId), to: none }],
        reach: t("hq.catalog.reach.nobody"),
      }
    );
  }
  const reach = t("hq.catalog.reach.tier", { tier: tierName(itemTier) });
  if (item?.itemId === itemId) {
    const steps = [{ from: tierName(item.tier), to: tierName(itemTier) }];
    return item.tier !== itemTier && { what: itemName(itemId), steps, reach };
  }
  const from = item === null ? none : itemName(item.itemId);
  return { what: tierName(itemTier), steps: [{ from, to: itemName(itemId) }], reach };
}

// ---------------------------------------------------------------- the event templates

/** What saving a template does: it reaches the events that are made from it afterwards, a new one only once it is offered. */
export function templateBecoming(
  row: TemplateAdmin | null,
  draft: TemplateDraft,
  language: Language,
): readonly Becoming[] {
  const t = translatorFor(language);
  const reach = t("hq.catalog.reach.newEvents");
  const steps = nameSteps(row?.name ?? null, draft.name, language);
  const offered = (on: boolean) =>
    t(on ? "console.catalog.templates.enabled" : "console.catalog.templates.off");
  if (row === null) {
    return only([{ steps, reach: draft.enabled ? reach : offered(false) }]);
  }
  const was = templateDraftOf(row);
  const other = (what: Becoming["what"], changed: boolean): Maybe =>
    changed && {
      ...(what === undefined ? {} : { what }),
      steps: [{ to: t("console.catalog.changed") }],
      reach,
    };
  const described = nameSteps(was.description, draft.description, language).length > 0;
  return only([
    { steps, reach },
    draft.enabled !== was.enabled && {
      steps: [{ from: offered(was.enabled), to: offered(draft.enabled) }],
      reach,
    },
    other(t("console.catalog.templates.description"), described),
    ...setupBecoming(row.body, draft.body, { language, t }).map((one) => ({ ...one, reach })),
  ]);
}

/** How many quests and rewards a template brings, each as a label with its number. */
const BRINGS = {
  quests: "hq.questify.quests",
  rewards: "hq.catalog.template.rewards",
} as const;

/** What the setup brings before and after; a change that leaves both numbers as they are is only named. */
function setupBecoming(
  was: unknown,
  typed: string,
  { language, t }: Speaks,
): readonly Omit<Becoming, "reach">[] {
  const body = parseBody(typed);
  if (body === undefined || JSON.stringify(body) === JSON.stringify(was)) {
    return [];
  }
  const [before, after] = [templateCounts(was), templateCounts(body)];
  const steps = (["quests", "rewards"] as const).flatMap((kind): readonly Step[] => {
    const [from, to] = [before?.[kind], after?.[kind]];
    return from === undefined || to === undefined || from === to
      ? []
      : [
          {
            from: t(BRINGS[kind], { count: formatNumber(from, language) }),
            to: formatNumber(to, language),
          },
        ];
  });
  const changed = { to: t("console.catalog.changed") };
  return steps.length > 0
    ? [{ steps }]
    : [{ what: t("console.catalog.templates.setup"), steps: [changed] }];
}
