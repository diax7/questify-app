"use client";

import { formatNumber, type Language } from "@questify/shared";
import type { MouseEvent, ReactNode } from "react";
import styles from "#src/components/console/catalog.module.css";
import { AMOUNT_ART } from "#src/components/console/CatalogAmounts.tsx";
import { TemplateCover } from "#src/components/console/CatalogTemplates.tsx";
import { LongList } from "#src/components/console/LongList.tsx";
import { NothingFound, Part } from "#src/components/console/Parts.tsx";
import { BadgePicture, Crest, ItemPicture } from "#src/components/console/PlayerView.tsx";
import { WEB_ART } from "#src/lib/art-names.ts";
import {
  byTab,
  entriesOf,
  findEntries,
  type CatalogDocs,
  type Entry,
  type EntryLook,
} from "#src/lib/catalog-find.ts";
import {
  ACHIEVEMENTS_API,
  AMOUNTS_API,
  LEVEL_TITLES_API,
  TEMPLATES_API,
  readAchievements,
  readAmounts,
  readLevelTitles,
  readTemplates,
} from "#src/lib/console-catalog.ts";
import { ITEMS_API, XP_TABLE_API, readItems, readXpTable } from "#src/lib/console-catalog-xp.ts";
import { translatorFor } from "#src/lib/language.ts";
import { useConsoleRead, type ConsoleRead } from "#src/lib/use-console-read.ts";
import { ArtImage } from "#src/ui/ArtImage.tsx";
import { Failed } from "#src/ui/Failed.tsx";
import { ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { ListRow } from "#src/ui/ListRow.tsx";
import { Skeleton } from "#src/ui/Skeleton.tsx";

type Speaks = Readonly<{ language: Language }>;

const answerOf = <T,>(state: ConsoleRead<T>): T | undefined =>
  state.kind === "ready" ? state.value : undefined;

type Coming = Readonly<{ [Doc in keyof CatalogDocs]: CatalogDocs[Doc] | undefined }>;

const isWhole = (docs: Coming): docs is CatalogDocs => !Object.values(docs).includes(undefined);

/** What all five tabs hold, read once somebody searches: a search over half of them would say "No matches" and be wrong. */
function useCatalogDocs() {
  const table = useConsoleRead(XP_TABLE_API, readXpTable);
  const titles = useConsoleRead(LEVEL_TITLES_API, readLevelTitles);
  const items = useConsoleRead(ITEMS_API, readItems);
  const achievements = useConsoleRead(ACHIEVEMENTS_API, readAchievements);
  const templates = useConsoleRead(TEMPLATES_API, readTemplates);
  const amounts = useConsoleRead(AMOUNTS_API, readAmounts);
  const all = [table, titles, items, achievements, templates, amounts];
  const failed = all.filter(({ state }) => state.kind === "failed");
  const docs: Coming = {
    table: answerOf(table.state),
    titles: answerOf(titles.state),
    items: answerOf(items.state),
    achievements: answerOf(achievements.state),
    templates: answerOf(templates.state),
    amounts: answerOf(amounts.state),
  };
  return {
    docs,
    failed: failed.length > 0,
    busy: all.some(({ busy }) => busy),
    again: () => failed.forEach(({ reload }) => void reload()),
  };
}

/** What a thing of any kind looks like at the start of its row. */
function Picture({ look }: Readonly<{ look: EntryLook }>): ReactNode {
  switch (look.kind) {
    case "level":
      return <Crest level={look.level} size={40} />;
    case "item":
      return <ItemPicture {...look.item} size={44} />;
    case "achievement":
      return <BadgePicture visualKey={look.visualKey} size={44} />;
    case "template":
      return <TemplateCover of={look.key} />;
    case "amount":
      return <ArtImage src={WEB_ART[AMOUNT_ART[look.amount]]} width={44} height={44} />;
  }
}

/** The address of the row that was pressed, when the press means this page and not a new tab of the browser. */
function pressedIn(event: MouseEvent): string | null {
  const elsewhere = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
  const link = event.target instanceof Element ? event.target.closest("a") : null;
  return elsewhere || link === null ? null : link.getAttribute("href");
}

type Opens = Readonly<{
  /** The address of a thing on its own tab. */
  hrefOf: (one: Entry) => string;
  /** Goes there, with the question first when that would lose something. */
  open: (one: Entry) => void;
}>;

function Groups({
  language,
  found,
  hrefOf,
  open,
}: Speaks & Opens & Readonly<{ found: readonly Entry[] }>) {
  const t = translatorFor(language);
  const press = (event: MouseEvent) => {
    const href = pressedIn(event);
    const one = found.find((entry) => entry.edit !== null && hrefOf(entry) === href);
    if (one !== undefined) {
      event.preventDefault();
      open(one);
    }
  };
  return (
    <div className={styles.found} onClickCapture={press}>
      {byTab(found).map(({ tab, label, rows }) => (
        <Part key={tab} title={t(label)} count={formatNumber(rows.length, language)}>
          <LongList
            language={language}
            label={t(label)}
            rows={rows}
            first={5}
            row={(one) => (
              <ListRow
                key={one.edit ?? "first"}
                language={language}
                picture={<Picture look={one.look} />}
                title={one.title}
                href={one.edit === null ? undefined : hrefOf(one)}
                facts={one.facts}
              />
            )}
          />
        </Part>
      ))}
    </div>
  );
}

/**
 * What the search in the head of the catalog finds on all of its tabs, under their names, in place of the open one. A row
 * leads to the thing on its own tab; the words stay when there is none.
 */
export function CatalogFound({
  language,
  query,
  clear,
  ...opens
}: Speaks & Opens & Readonly<{ query: string; clear: () => void }>) {
  const t = translatorFor(language);
  const { docs, failed, busy, again } = useCatalogDocs();
  const found = isWhole(docs) ? findEntries(query, entriesOf(docs, language)) : null;
  return (
    <>
      <ScreenReaderOnly>
        <span role="status">
          {found === null
            ? null
            : t("hq.catalog.found", { count: formatNumber(found.length, language) })}
        </span>
      </ScreenReaderOnly>
      {failed ? (
        <Failed language={language} busy={busy} retry={again} />
      ) : found === null ? (
        <Skeleton label={t("common.loading")} shape="list" />
      ) : found.length === 0 ? (
        <NothingFound language={language} clear={clear} />
      ) : (
        <Groups language={language} found={found} {...opens} />
      )}
    </>
  );
}
