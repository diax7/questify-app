import {
  XP_AMOUNTS,
  formatNumber,
  toWesternDigits,
  type AchievementAdmin,
  type AmountsAdmin,
  type ItemAdmin,
  type Language,
  type LevelTitlesAdmin,
  type TemplateAdmin,
  type XpTableAdmin,
} from "@questify/shared";
import { givenBy } from "#src/lib/console-becoming.ts";
import {
  CATALOG_LABEL,
  amountLabel,
  levelTitlesDraftOf,
  wholeNumber,
  type CatalogTab,
} from "#src/lib/console-catalog.ts";
import { spanOf, titleGroups, xpDraftOf } from "#src/lib/console-catalog-xp.ts";
import { textIn } from "#src/lib/console-daily.ts";
import { plainText, wordsTyped } from "#src/lib/find-text.ts";
import { translatorFor } from "#src/lib/language.ts";

/** What the tabs of the catalog hold, as it is saved. */
export type CatalogDocs = Readonly<{
  table: XpTableAdmin;
  titles: LevelTitlesAdmin;
  items: readonly ItemAdmin[];
  achievements: readonly AchievementAdmin[];
  templates: readonly TemplateAdmin[];
  amounts: AmountsAdmin;
}>;

/** What stands before its name. */
export type EntryLook =
  | Readonly<{ kind: "level"; level: number }>
  | Readonly<{ kind: "item"; item: ItemAdmin }>
  | Readonly<{ kind: "achievement"; visualKey: string }>
  | Readonly<{ kind: "template"; key: string }>
  | Readonly<{ kind: "amount"; amount: (typeof XP_AMOUNTS)[number] }>;

/** One thing of the catalog, as the search over all of its tabs finds it. */
export type Entry = Readonly<{
  tab: CatalogTab;
  /** What it is called in the address of its tab; null for the first level, which opens nothing. */
  edit: string | null;
  title: string;
  facts: readonly string[];
  look: EntryLook;
  /** All its row says, in both languages, plain. */
  words: string;
}>;

/** What a row says in a language: its name first, then its facts. */
type Says = (language: Language) => readonly string[];

/** "7,700" and "7700" are one number, and «٧٧٠٠» is that one too. */
const oneNumber = (text: string): string =>
  toWesternDigits(text).replace(/(\d)[,٬](?=\d{3})/g, "$1");

function entry(about: Omit<Entry, "title" | "facts" | "words">, language: Language, says: Says) {
  const [title = "", ...facts] = says(language);
  const words = plainText(oneNumber([...says("ar"), ...says("en")].join(" ")));
  return { ...about, title, facts, words };
}

function levelsOf({ table, titles, items }: CatalogDocs, language: Language): readonly Entry[] {
  const levels = table.levels.map(({ level, xpFrom, itemId }) => {
    const reward = items.find(({ id }) => id === itemId);
    const edit = level === 1 ? null : `level-${level}`;
    return entry({ tab: "levels", edit, look: { kind: "level", level } }, language, (code) => {
      const t = translatorFor(code);
      return [
        t("console.catalog.xp.level", { level: formatNumber(level, code) }),
        t("explore.xp", { xp: formatNumber(xpFrom, code) }),
        ...(reward === undefined ? [] : [textIn(reward.name, code)]),
      ];
    });
  });
  const named = titleGroups(xpDraftOf(table), levelTitlesDraftOf(titles)).flatMap((group) => {
    const { at, title } = group;
    if (at === null || title === null) {
      return [];
    }
    const look = { kind: "level", level: wholeNumber(title.levelFrom) } as const;
    const says: Says = (code) => [textIn(title.name, code), spanOf(group.levels, title, code)];
    return [entry({ tab: "levels", edit: `title-${at}`, look }, language, says)];
  });
  return [...levels, ...named];
}

const itemsOf = ({ items, achievements }: CatalogDocs, language: Language): readonly Entry[] =>
  items.map((item) =>
    entry({ tab: "items", edit: item.id, look: { kind: "item", item } }, language, (code) => [
      textIn(item.name, code),
      translatorFor(code)(`console.catalog.items.kind.${item.kind}`),
      givenBy(item, achievements, code),
    ]),
  );

const achievementsOf = ({ items, achievements }: CatalogDocs, language: Language) =>
  achievements.map(({ id, name, metric, visualKey, item }) => {
    const reward = items.find((one) => one.id === item?.itemId);
    const look = { kind: "achievement", visualKey } as const;
    return entry({ tab: "achievements", edit: id, look }, language, (code) => [
      textIn(name, code),
      translatorFor(code)(`console.catalog.achievements.metric.${metric}`),
      ...(reward === undefined ? [] : [textIn(reward.name, code)]),
    ]);
  });

const templatesOf = ({ templates }: CatalogDocs, language: Language): readonly Entry[] =>
  templates.map(({ key, name }) =>
    entry({ tab: "templates", edit: key, look: { kind: "template", key } }, language, (code) => [
      textIn(name, code),
    ]),
  );

const amountsOf = ({ amounts }: CatalogDocs, language: Language): readonly Entry[] =>
  XP_AMOUNTS.map((amount) =>
    entry({ tab: "amounts", edit: amount, look: { kind: "amount", amount } }, language, (code) => {
      const t = translatorFor(code);
      return [
        t(amountLabel("xp", amount)),
        t("explore.xp", { xp: formatNumber(amounts.xp[amount], code) }),
      ];
    }),
  );

/** Everything in the catalog as rows, in the order a search shows them: a level before what it gives. */
export const entriesOf = (docs: CatalogDocs, language: Language): readonly Entry[] =>
  [levelsOf, itemsOf, achievementsOf, templatesOf, amountsOf].flatMap((of) => of(docs, language));

/** A number is found whole: 12 is neither in 112 nor in 1,200. */
const holds = (text: string, word: string): boolean =>
  /^\d+$/.test(word) ? text.split(/\D+/).includes(word) : text.includes(word);

/** The rows that say every word somebody typed, in either language. */
export function findEntries(query: string, entries: readonly Entry[]): readonly Entry[] {
  const words = wordsTyped(oneNumber(query));
  return entries.filter((one) => words.every((word) => holds(one.words, word)));
}

/** What was found, under the name of its tab. */
export const byTab = (found: readonly Entry[]) =>
  [...new Set(found.map(({ tab }) => tab))].map((tab) => ({
    tab,
    label: CATALOG_LABEL[tab],
    rows: found.filter((one) => one.tab === tab),
  }));
