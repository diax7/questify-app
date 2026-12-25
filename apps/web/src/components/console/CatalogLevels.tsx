"use client";

import {
  formatNumber,
  type ItemAdmin,
  type Language,
  type LevelTitlesAdmin,
  type XpTableAdmin,
} from "@questify/shared";
import type { ReactNode } from "react";
import { Answer } from "#src/components/console/Answer.tsx";
import { becomes } from "#src/components/console/Becomes.tsx";
import styles from "#src/components/console/catalog.module.css";
import { LevelDrawer, TitleDrawer } from "#src/components/console/CatalogLevelDrawers.tsx";
import { Part, Split } from "#src/components/console/Parts.tsx";
import { Crest, ItemPicture } from "#src/components/console/PlayerView.tsx";
import {
  levelKey,
  openAt,
  titleKey,
  useLevels,
  type Levels,
} from "#src/components/console/use-levels.tsx";
import { axisTicks } from "#src/lib/analytics.ts";
import { levelsBecoming, type Becoming } from "#src/lib/console-becoming.ts";
import { LEVEL_TITLES_API, readLevelTitles, wholeNumber } from "#src/lib/console-catalog.ts";
import {
  ITEMS_API,
  XP_TABLE_API,
  readItems,
  readXpTable,
  spanOf,
  titleGroups,
  type TitleGroup,
  type XpRowDraft,
} from "#src/lib/console-catalog-xp.ts";
import { textIn } from "#src/lib/console-daily.ts";
import { translatorFor } from "#src/lib/language.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { LineChart } from "#src/ui/Charts.tsx";
import { ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { Icon, LookAgain } from "#src/ui/Icon.tsx";
import { IconButton } from "#src/ui/IconControl.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import { SaveBar } from "#src/ui/SaveBar.tsx";
import { Section } from "#src/ui/Section.tsx";

type Speaks = Readonly<{ language: Language }>;
type Items = readonly ItemAdmin[];

/** The XP every level starts at, as one line: how much steeper the road gets. */
function Curve({ language, rows }: Speaks & Readonly<{ rows: readonly XpRowDraft[] }>) {
  const t = translatorFor(language);
  const points = rows
    .map(({ level, xpFrom }) => {
      const label = t("console.catalog.xp.level", { level: formatNumber(level, language) });
      return { x: level, value: wholeNumber(xpFrom), label, short: label };
    })
    .filter(({ value }) => Number.isFinite(value));
  const top = Math.max(0, ...points.map(({ value }) => value));
  return (
    <LineChart
      points={points}
      ticks={axisTicks(top)}
      name={t("hq.catalog.chart")}
      summary={t("hq.catalog.curve", {
        count: formatNumber(rows.length, language),
        xp: formatNumber(top, language),
      })}
      format={(value) => formatNumber(value, language)}
    />
  );
}

/**
 * One level: its crest, what it gives and where it starts, as a tile and on a phone as a row. The first is where everybody
 * begins, so nothing opens, and it does not look as if it would.
 */
function LevelTile({
  language,
  row: { level, xpFrom, itemId },
  items,
  wrong,
}: Speaks & Readonly<{ row: XpRowDraft; items: Items; wrong: boolean }>) {
  const t = translatorFor(language);
  const { editing, edit } = useDrawerAddress();
  const start = wholeNumber(xpFrom);
  const reward = items.find(({ id }) => id === itemId);
  const inside: ReactNode = (
    <>
      <span className={styles.levelTop}>
        <ScreenReaderOnly>
          {t("console.catalog.xp.level", { level: formatNumber(level, language) })}{" "}
        </ScreenReaderOnly>
        <Crest level={level} size={40} />
        {reward === undefined ? null : <ItemPicture {...reward} size={36} />}
      </span>
      <span className={styles.gives}>
        {reward === undefined ? null : textIn(reward.name, language)}
      </span>
      <span className={styles.starts}>
        {Number.isNaN(start) ? (
          <LookAgain />
        ) : (
          <bdi>{t("explore.xp", { xp: formatNumber(start, language) })}</bdi>
        )}
      </span>
    </>
  );
  return (
    <li>
      {level === 1 ? (
        <div className={styles.level}>{inside}</div>
      ) : (
        <button
          type="button"
          className={styles.level}
          data-current={editing === levelKey(level) ? "" : undefined}
          data-wrong={wrong ? "" : undefined}
          onClick={() => edit(levelKey(level))}
        >
          {inside}
          <span className={styles.opens}>
            <Icon name="next" mirror />
          </span>
        </button>
      )}
    </li>
  );
}

/** A title with the levels it names under it. */
function Group({
  language,
  group: { at, title, levels },
  items,
  wrong,
  children,
}: Speaks &
  Readonly<{
    group: TitleGroup;
    items: Items;
    wrong: ReadonlySet<string>;
    /** What stands after its last level. */
    children?: ReactNode;
  }>) {
  const t = translatorFor(language);
  const { edit } = useDrawerAddress();
  const span = spanOf(levels, title, language);
  const name = title === null ? "" : textIn(title.name, language);
  return (
    <section className={styles.group} aria-label={name === "" ? span : name}>
      <div className={styles.groupHead}>
        {name === "" ? null : <h3 className={styles.groupName}>{name}</h3>}
        <span className={styles.span}>{span}</span>
        {at === null ? null : (
          <IconButton
            icon="edit"
            label={t("console.catalog.edit", { name })}
            onClick={() => edit(titleKey(at))}
          />
        )}
      </div>
      {levels.length === 0 ? null : (
        <ol className={styles.levels}>
          {levels.map((row) => (
            <LevelTile
              key={row.level}
              language={language}
              row={row}
              items={items}
              wrong={wrong.has(levelKey(row.level))}
            />
          ))}
          {children}
        </ol>
      )}
    </section>
  );
}

/** The road: every level under its title, a place for one more at the end, and the way to a new title. */
function Road({ language, items, levels }: Speaks & Readonly<{ items: Items; levels: Levels }>) {
  const t = translatorFor(language);
  const { edit } = useDrawerAddress();
  const { rows, titles, wrong, busy, addLevel, addTitle } = levels;
  const groups = titleGroups(rows, titles);
  const last = groups.findLast((group) => group.levels.length > 0);
  return (
    <>
      {groups.map((group) => (
        <Group
          key={group.at ?? "none"}
          language={language}
          group={group}
          items={items}
          wrong={wrong}
        >
          {group === last && rows.length < 100 ? (
            <li>
              <button
                type="button"
                className={styles.add}
                disabled={busy}
                onClick={() => edit(levelKey(addLevel()))}
              >
                <Icon name="plus" />
                {t("console.catalog.xp.add")}
              </button>
            </li>
          ) : null}
        </Group>
      ))}
      <Button size="sm" disabled={busy} onClick={() => edit(titleKey(addTitle()))}>
        <Icon name="plus" />
        {t("console.catalog.levels.add")}
      </Button>
    </>
  );
}

/** The drawer the address opens: one level, or one title. */
function OpenDrawer({
  language,
  ...about
}: Speaks & Readonly<{ items: Items; levels: Levels; becoming: readonly Becoming[] }>) {
  const { levels } = about;
  const { editing } = useDrawerAddress();
  const level = openAt(editing, "level");
  const at = openAt(editing, "title");
  if (level !== undefined && level > 1 && levels.typed.rows[level - 1] !== undefined) {
    return <LevelDrawer key={editing} language={language} level={level} {...about} />;
  }
  return at !== undefined && levels.typed.titles[at] !== undefined ? (
    <TitleDrawer key={editing} language={language} at={at} {...about} />
  ) : null;
}

function LevelsForm({
  language,
  table,
  set,
  items,
  reload,
  refresh,
}: Speaks &
  Readonly<{
    table: XpTableAdmin;
    set: LevelTitlesAdmin;
    items: Items;
    reload: () => Promise<void>;
    refresh: () => Promise<void>;
  }>) {
  const t = translatorFor(language);
  const levels = useLevels(language, { table, set, reload, refresh });
  const { rows, typed, unsaved, busy, save, discard, backTable, backTitles, dialog } = levels;
  const becoming = levelsBecoming({ table, set }, { ...typed, rows }, items, language);
  const menuOf = (title: string, revertible: boolean, select: () => void) => (
    <RowMenu
      language={language}
      title={title}
      items={[revertible && !unsaved && { label: t("hq.goBack"), icon: "undo", select }]}
    />
  );
  const xp = t("hq.catalog.chart");
  const names = t("console.catalog.tab.levels");
  return (
    <>
      <Split
        sideLast
        side={
          <Section title={xp} look="sub" actions={menuOf(xp, table.revertible, backTable)}>
            <Curve language={language} rows={rows} />
          </Section>
        }
      >
        <Part title={names} action={menuOf(names, set.revertible, backTitles)}>
          <Road language={language} items={items} levels={levels} />
        </Part>
      </Split>
      <SaveBar
        language={language}
        unsaved={unsaved}
        saving={busy}
        outcome={becomes(language, becoming)}
        discard={discard}
        save={() => save()}
      />
      <OpenDrawer language={language} items={items} levels={levels} becoming={becoming} />
      {dialog}
    </>
  );
}

/**
 * The levels (T-709b, T-709d, FR-1403, ADR-440): where each starts in XP, what it gives and what players on it are called.
 * The table and the titles are two documents that are edited here together: everything typed waits in the page's one save
 * bar, and a save says first how many players would go up or down.
 */
export function CatalogLevels({ language }: Speaks) {
  const table = useConsoleRead(XP_TABLE_API, readXpTable);
  const titles = useConsoleRead(LEVEL_TITLES_API, readLevelTitles);
  const given = useConsoleRead(ITEMS_API, readItems);
  const all = [table, titles, given];
  const reload = async () => {
    await Promise.all(all.map((read) => read.reload()));
  };
  const refresh = async () => {
    await Promise.all(all.map((read) => read.refresh()));
  };
  return (
    <Answer language={language} read={table}>
      {(levels) => (
        <Answer language={language} read={titles}>
          {(set) => (
            <Answer language={language} read={given}>
              {(items) => (
                <LevelsForm
                  language={language}
                  table={levels}
                  set={set}
                  items={items}
                  reload={reload}
                  refresh={refresh}
                />
              )}
            </Answer>
          )}
        </Answer>
      )}
    </Answer>
  );
}
