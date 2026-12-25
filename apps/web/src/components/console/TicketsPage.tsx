"use client";

import { TICKET_KINDS, type Language, type TicketKind } from "@questify/shared";
import { usePathname, useSearchParams } from "next/navigation";
import styles from "#src/components/console/console.module.css";
import { GrowingRows } from "#src/components/console/GrowingRows.tsx";
import { Choices, Only } from "#src/components/console/Only.tsx";
import { nameIn } from "#src/lib/console.ts";
import {
  TICKETS_API,
  consoleTicketQuery,
  readConsoleTickets,
  type ConsoleCounts,
  type ConsoleSource,
  type ConsoleTab,
  type ConsoleTicketRow,
} from "#src/lib/console-tickets.ts";
import { momentText } from "#src/lib/console-today.ts";
import { quoted } from "#src/lib/inbox.ts";
import { translatorFor } from "#src/lib/language.ts";
import { handleOf } from "#src/lib/players.ts";
import { kindArt, kindKey, outcomeKey } from "#src/lib/tickets.ts";
import { useConsolePages } from "#src/lib/use-console-pages.ts";
import { useNow } from "#src/lib/use-now.ts";
import { addressWith } from "#src/ui/address.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { ListRow } from "#src/ui/ListRow.tsx";
import { ListToolbar, NoMatch, type ListFilter } from "#src/ui/ListToolbar.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";

type Speaks = Readonly<{ language: Language }>;

const SOURCES: readonly ConsoleSource[] = ["direct", "escalated"];

/** Which requests are listed, from the address (`?status=closed&kind=app_problem&from=direct`). */
function useQueueFilter() {
  const pathname = usePathname();
  const params = useSearchParams();
  const tab: ConsoleTab = params.get("status") === "closed" ? "closed" : "open";
  const kind = TICKET_KINDS.find((one) => one === params.get("kind")) ?? null;
  const source = SOURCES.find((one) => one === params.get("from")) ?? null;
  const set = (changes: Readonly<Record<string, string | null>>) =>
    window.history.replaceState(null, "", addressWith(pathname, params, changes));
  const filter: ListFilter = {
    // The open ones are always offered, also when none is open.
    show: tab === "open" ? "all" : tab,
    query: "",
    setShow: (key) => set({ status: key === "closed" ? key : null }),
    setQuery: () => undefined,
    clear: () => set({ status: null, kind: null, from: null }),
    active: tab !== "open" || kind !== null || source !== null,
  };
  return { tab, kind, source, filter, set };
}

function QueueTools({
  language,
  counts,
  kind,
  source,
  filter,
  set,
}: Speaks &
  Readonly<{
    counts: ConsoleCounts | undefined;
    kind: TicketKind | null;
    source: ConsoleSource | null;
    filter: ListFilter;
    set: (changes: Readonly<Record<string, string | null>>) => void;
  }>) {
  const t = translatorFor(language);
  return (
    <ListToolbar
      language={language}
      list={filter}
      total={0}
      filters={[
        { key: "all", label: t("studio.list.open"), count: counts?.open },
        { key: "closed", label: t("hq.tickets.closed"), count: counts?.closed },
      ]}
      action={
        <Choices>
          <Only
            label={t("tickets.kindFilter")}
            all={t("tickets.allKinds")}
            options={TICKET_KINDS.map((value) => ({ value, label: t(kindKey(value)) }))}
            value={kind}
            choose={(chosen) => set({ kind: chosen })}
          />
          <Only
            label={t("console.tickets.source")}
            all={t("console.tickets.allSources")}
            options={SOURCES.map((value) => ({ value, label: t(`console.tickets.${value}`) }))}
            value={source}
            choose={(chosen) => set({ from: chosen })}
          />
        </Choices>
      }
    />
  );
}

function TicketRow({
  language,
  row,
  now,
}: Speaks & Readonly<{ row: ConsoleTicketRow; now: number | null }>) {
  const t = translatorFor(language);
  const closed = row.status === "closed";
  return (
    <ListRow
      language={language}
      art={kindArt(row.kind)}
      title={handleOf(row.username, language)}
      href={`/${language}/console/tickets/${row.id}`}
      state={row.marked ? <Badge tone="warning">{t("tickets.marked")}</Badge> : undefined}
      facts={[
        t(kindKey(row.kind)),
        closed ? t(outcomeKey(row)) : null,
        row.event === null ? null : nameIn(row.event.name, language),
      ]}
      figure={now === null ? undefined : momentText(row.createdAt, now, language)}
      quote={quoted(row.preview, language)}
    />
  );
}

/**
 * Questify's own help requests (T-312, FR-1823): the open ones oldest first, the closed ones newest first, by kind and
 * by where they come from. Each opens its own page. The API writes down every look.
 */
export function TicketsPage({ language }: Speaks) {
  const t = translatorFor(language);
  const now = useNow();
  const { tab, kind, source, filter, set } = useQueueFilter();
  const list = useConsolePages<ConsoleTicketRow, string, ConsoleCounts>(
    (cursor) => `${TICKETS_API}${consoleTicketQuery(tab, kind, source, cursor)}`,
    readConsoleTickets,
  );
  return (
    <Stack>
      <PageHeader title={t("console.tickets.title")} />
      <div className={styles.filters}>
        <QueueTools
          language={language}
          counts={list.extra}
          kind={kind}
          source={source}
          filter={filter}
          set={set}
        />
      </div>
      <GrowingRows
        language={language}
        label={t("console.tickets.title")}
        list={list}
        empty={
          filter.active ? (
            <NoMatch language={language} list={filter} />
          ) : (
            <StateView art="guide-sleep" title={t("tickets.empty")} />
          )
        }
        row={(row) => <TicketRow key={row.id} language={language} row={row} now={now} />}
      />
    </Stack>
  );
}
