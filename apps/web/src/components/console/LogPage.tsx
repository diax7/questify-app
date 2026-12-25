"use client";

import {
  formatLocalDate,
  type AdminLogEntry,
  type Language,
  type MessageKey,
} from "@questify/shared";
import { usePathname, useSearchParams } from "next/navigation";
import { useMemo } from "react";
import styles from "#src/components/console/console.module.css";
import { Moment } from "#src/components/console/Days.tsx";
import { GrowingRows } from "#src/components/console/GrowingRows.tsx";
import { LogFilterDrawer } from "#src/components/console/LogFilterDrawer.tsx";
import { nameIn, underLine } from "#src/lib/console.ts";
import { historyKeyOf, historyReasonKeyOf } from "#src/lib/console-history.ts";
import {
  LOG_FILTERS,
  addressOf,
  filtersIn,
  logPath,
  readLog,
  type LogFilter,
  type LogFilters,
} from "#src/lib/console-log.ts";
import { isolate, translatorFor } from "#src/lib/language.ts";
import { useConsolePages } from "#src/lib/use-console-pages.ts";
import { addressWith, useDrawerAddress } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { ListRow } from "#src/ui/ListRow.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";

type Speaks = Readonly<{ language: Language }>;
type Narrow = (change: LogFilters) => void;

const actionName = (action: string, language: Language): string => {
  const words = historyKeyOf(action);
  // An action a newer API added has no words yet: its stored name, a code.
  return words === undefined ? action : translatorFor(language)(words);
};

/** The page of the console about the thing an entry is about, when it has one. */
function hrefOf({ event, organizer }: AdminLogEntry, language: Language): string | undefined {
  const pages = `/${language}/console`;
  if (event !== null) {
    return `${pages}/events/${event.id}`;
  }
  return organizer === null ? undefined : `${pages}/organizers/${organizer.id}`;
}

function reasonOf({ action, reason }: AdminLogEntry, language: Language): string | null {
  const key = reason === null ? undefined : historyReasonKeyOf(action, reason);
  return key === undefined ? reason : translatorFor(language)(key);
}

/** What it was done with, and why where somebody wrote a reason: the line under what happened. */
const underOf = (entry: AdminLogEntry, language: Language): string | undefined =>
  underLine(language, [
    entry.event === null ? null : nameIn(entry.event.name, language),
    entry.organizer?.name,
    reasonOf(entry, language),
  ]);

/** When, what an admin did and to what, and at the end who it was. Its menu narrows the log to the ones like it. */
function Entry({
  language,
  entry,
  filters,
  narrow,
}: Speaks & Readonly<{ entry: AdminLogEntry; filters: LogFilters; narrow: Narrow }>) {
  const t = translatorFor(language);
  const { admin, organizer, event, action, support, at } = entry;
  const only = (filter: "admin" | "organizer" | "event" | "action", value: string | undefined) =>
    value !== undefined &&
    filters[filter] === undefined && {
      label: t(`hq.log.only.${filter}`),
      icon: "search" as const,
      select: () => narrow({ [filter]: value }),
    };
  return (
    <ListRow
      language={language}
      title={actionName(action, language)}
      href={hrefOf(entry, language)}
      picture={<Moment at={at} />}
      quote={underOf(entry, language)}
      facts={[admin?.name, support ? t("console.organizer.bySupport") : null]}
      menu={[
        only("admin", admin?.id),
        only("organizer", organizer?.id),
        only("event", event?.id),
        only("action", action),
      ]}
    />
  );
}

/** For whom or for which day a filter that is on narrows the log. */
function aboutOf(
  filter: LogFilter,
  value: string,
  rows: readonly AdminLogEntry[],
  language: Language,
): string | undefined {
  // The names stand in the entries: every one that passed the filter has the one it is about.
  const [first] = rows;
  const about: Readonly<Record<LogFilter, () => string | undefined>> = {
    admin: () => first?.admin?.name,
    organizer: () => first?.organizer?.name,
    event: () => (first?.event ? nameIn(first.event.name, language) : undefined),
    action: () => actionName(value, language),
    from: () => formatLocalDate(value, language),
    to: () => formatLocalDate(value, language),
    views: () => undefined,
  };
  return about[filter]();
}

/** What a filter is called. */
const FILTER_NAMES = {
  admin: "hq.log.admin",
  organizer: "hq.organizer",
  event: "console.player.ledger.event",
  action: "hq.log.action",
  from: "hq.log.from",
  to: "hq.log.to",
  views: "hq.log.views",
} as const satisfies Readonly<Record<LogFilter, MessageKey>>;

/** What narrows the log now; pressing one takes it away. */
function Filters({
  language,
  filters,
  rows,
  narrow,
}: Speaks & Readonly<{ filters: LogFilters; rows: readonly AdminLogEntry[]; narrow: Narrow }>) {
  const t = translatorFor(language);
  const on = LOG_FILTERS.flatMap((filter) => {
    const value = filters[filter];
    if (value === undefined) {
      return [];
    }
    const name = t(FILTER_NAMES[filter]);
    const about = aboutOf(filter, value, rows, language);
    return [
      { filter, text: about === undefined ? name : t("hq.fact", { name, value: isolate(about) }) },
    ];
  });
  return on.length === 0 ? null : (
    <div className={styles.choices}>
      {on.map(({ filter, text }) => (
        <Button
          key={filter}
          size="sm"
          aria-label={t("hq.log.drop", { filter: text })}
          onClick={() => narrow({ [filter]: undefined })}
        >
          {text}
          <Icon name="close" />
        </Button>
      ))}
    </div>
  );
}

/**
 * What Questify's admins did, newest first (C-08, ruling R5). That one only looked at something is left out until it is
 * asked for. The API writes down every read of it, since it names people: nothing reads it but opening it, a filter and
 * "More".
 */
export function LogPage({ language }: Speaks) {
  const t = translatorFor(language);
  const pathname = usePathname();
  const search = useSearchParams();
  const drawer = useDrawerAddress();
  const filters = useMemo(() => filtersIn(search), [search]);
  const list = useConsolePages((after: string | null) => logPath(filters, after), readLog);
  const rows = list.state.kind === "ready" ? list.state.value : [];
  const hrefWith = (change: LogFilters) =>
    addressWith(pathname, search, { ...addressOf({ ...filters, ...change }), new: null });
  // Each narrowing is a step the browser's Back button takes back.
  const narrow: Narrow = (change) => window.history.pushState(null, "", hrefWith(change));
  const clear = () => narrow(Object.fromEntries(LOG_FILTERS.map((name) => [name, undefined])));
  const title = t("hq.log");
  return (
    <Stack>
      <PageHeader
        title={title}
        primary={
          <Button onClick={drawer.add}>
            <Icon name="sliders" />
            {t("studio.list.filter")}
          </Button>
        }
      />
      <Filters language={language} filters={filters} rows={rows} narrow={narrow} />
      <GrowingRows
        language={language}
        label={title}
        list={list}
        momentOf={({ at }) => at}
        empty={
          Object.keys(filters).length === 0 ? (
            <StateView art="guide-sleep" title={t("hq.noLog")} />
          ) : (
            <StateView
              art="guide-search"
              title={t("studio.list.noMatch")}
              action={<Button onClick={clear}>{t("studio.list.clear")}</Button>}
            />
          )
        }
        row={(entry) => (
          <Entry
            key={entry.id}
            language={language}
            entry={entry}
            filters={filters}
            narrow={narrow}
          />
        )}
      />
      {drawer.adding ? (
        <LogFilterDrawer
          language={language}
          filters={filters}
          close={drawer.close}
          // The drawer was the step already: what it chose takes its place.
          show={(change) => window.history.replaceState(null, "", hrefWith(change))}
        />
      ) : null}
    </Stack>
  );
}
