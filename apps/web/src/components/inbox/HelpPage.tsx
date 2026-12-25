"use client";

import { EVENT_TICKET_KINDS, formatNumber, type Language, type TicketKind } from "@questify/shared";
import { usePathname, useSearchParams } from "next/navigation";
import { Ago } from "#src/components/inbox/Ago.tsx";
import { AllClear } from "#src/components/inbox/AllClear.tsx";
import { TicketDrawer } from "#src/components/inbox/TicketDrawer.tsx";
import { actionId, useAnswered, useNext } from "#src/components/inbox/use-answered.ts";
import { useDropDeadLink, useOpened } from "#src/components/inbox/use-opened.ts";
import { EventList } from "#src/components/organizer/EventList.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { previewOf, quoted } from "#src/lib/inbox.ts";
import { handleOf } from "#src/lib/players.ts";
import {
  TABS,
  TAB_KEYS,
  filtersFromQuery,
  isWaiting,
  kindArt,
  kindKey,
  outcomeKey,
  readTickets,
  tabCount,
  ticketQuery,
  type TeamTicket,
  type TicketPage,
  type TicketTab,
} from "#src/lib/tickets.ts";
import { usePages } from "#src/lib/use-pages.ts";
import { addressWith, useDrawerAddress } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { Select } from "#src/ui/Field.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { ListToolbar, NoMatch, type ListFilter } from "#src/ui/ListToolbar.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Stack } from "#src/ui/Section.tsx";

/** One request in a list; its name and its button open the same drawer. */
export function TicketRow({
  language,
  ticket,
  rowKey,
  href,
  open,
}: Readonly<{
  language: Language;
  ticket: TeamTicket;
  /** The request's key in the list it stands in, for the focus after an answer. */
  rowKey: string;
  href: string;
  open: () => void;
}>) {
  const t = useTranslator(language);
  const name = handleOf(ticket.username, language);
  const closed = ticket.status === "closed";
  return (
    <ListRow
      language={language}
      art={kindArt(ticket.kind)}
      title={name}
      href={href}
      state={ticket.marked ? <Badge tone="warning">{t("tickets.marked")}</Badge> : undefined}
      facts={[t(kindKey(ticket.kind)), closed ? t(outcomeKey(ticket)) : null]}
      figure={<Ago iso={ticket.closedAt ?? ticket.createdAt} language={language} />}
      quote={quoted(previewOf(ticket.text), language)}
      action={
        isWaiting(ticket) ? (
          <Button
            changes
            size="sm"
            id={actionId(rowKey)}
            aria-label={t("liveOps.rowAction", { action: t("liveOps.reply"), name })}
            onClick={open}
          >
            {t("liveOps.reply")}
          </Button>
        ) : undefined
      }
    />
  );
}

/** Which requests are listed, from the address (`?status=closed&kind=prize`), so a link opens the same list. */
function useTicketFilter() {
  const pathname = usePathname();
  const params = useSearchParams();
  const { tab, kind } = filtersFromQuery({
    status: params.get("status") ?? undefined,
    kind: params.get("kind") ?? undefined,
  });
  const show = (nextTab: TicketTab, nextKind: TicketKind | null) =>
    window.history.replaceState(
      null,
      "",
      addressWith(pathname, params, {
        status: nextTab === "open" ? null : nextTab,
        kind: nextKind,
        edit: null,
      }),
    );
  const filter: ListFilter = {
    // The list a team works from is always offered, also when nothing is open.
    show: tab === "open" ? "all" : tab,
    query: "",
    setShow: (key) => show(TABS.find((name) => name === key) ?? "open", kind),
    setQuery: () => undefined,
    clear: () => show("open", null),
    active: tab !== "open" || kind !== null,
  };
  return { tab, kind, filter, setKind: (next: TicketKind | null) => show(tab, next) };
}

/** A kind with how many of it wait, once that is known: "Prize (2)". */
const withCount = (name: string, count: number | undefined, language: Language): string =>
  count === undefined ? name : `${name} (${formatNumber(count, language)})`;

/** Nobody has asked for help so far, so there is nothing to choose between. */
const nobodyAsked = (counts: TicketPage["counts"] | undefined): boolean =>
  counts !== undefined && TABS.every((name) => tabCount(counts, name) === 0);

/** The status chips with their counts, and the kinds, each with how many of it wait (FR-1825). */
function HelpTools({
  language,
  filter,
  tab,
  kind,
  setKind,
  counts,
}: Readonly<{
  language: Language;
  filter: ListFilter;
  tab: TicketTab;
  kind: TicketKind | null;
  setKind: (kind: TicketKind | null) => void;
  counts: TicketPage["counts"] | undefined;
}>) {
  const t = useTranslator(language);
  const waiting = tab === "open" ? counts?.waitingByKind : undefined;
  return (
    <ListToolbar
      language={language}
      list={filter}
      total={0}
      filters={TABS.map((name) => ({
        key: name === "open" ? "all" : name,
        label: t(TAB_KEYS[name]),
        count: counts === undefined ? undefined : tabCount(counts, name),
      }))}
      action={
        <Select
          aria-label={t("tickets.kindFilter")}
          value={kind ?? ""}
          onChange={(chosen) =>
            setKind(EVENT_TICKET_KINDS.find((name) => name === chosen.target.value) ?? null)
          }
        >
          <option value="">{t("tickets.allKinds")}</option>
          {EVENT_TICKET_KINDS.map((name) => (
            <option key={name} value={name}>
              {withCount(t(kindKey(name)), waiting?.[name], language)}
            </option>
          ))}
        </Select>
      }
    />
  );
}

/**
 * The event's Help desk (T-310, T-312, FR-337 to FR-339, FR-1823): the open requests oldest first, the ones Questify
 * holds, and the closed ones newest first, by kind when asked for. A row opens its request beside the list; after an
 * answer the next request takes the focus.
 */
export function HelpPage({
  language,
  organizerId,
  eventId,
}: Readonly<{ language: Language; organizerId: string; eventId: string }>) {
  const t = useTranslator(language);
  const api = `/v1/organizers/${organizerId}/events/${eventId}`;
  const { tab, kind, filter, setKind } = useTicketFilter();
  const list = usePages({
    path: `${api}/tickets${ticketQuery(tab, kind, null)}`,
    read: readTickets,
    under: api,
  });
  const drawer = useDrawerAddress();
  const rows = list.pages.kind === "ready" ? list.pages.rows : [];
  const opened = useOpened(rows, drawer.editing);
  const answered = useAnswered(drawer.editing !== null, drawer.close);
  const next = useNext(
    rows.map(({ id }) => id),
    drawer.editing,
  );
  useDropDeadLink(
    list.pages.kind === "ready" && drawer.editing !== null && opened === null,
    drawer.close,
  );
  return (
    <Stack as="section" aria-labelledby="tickets-title">
      <PageHeader titleId="tickets-title" title={t("tickets.page")} />
      {!filter.active && nobodyAsked(list.extra) ? null : (
        <HelpTools
          language={language}
          filter={filter}
          tab={tab}
          kind={kind}
          setKind={setKind}
          counts={list.extra}
        />
      )}
      <EventList
        language={language}
        list={list}
        empty={
          filter.active ? (
            <NoMatch language={language} list={filter} />
          ) : (
            <AllClear language={language} />
          )
        }
      >
        <List label={t(TAB_KEYS[tab])}>
          {rows.map((ticket) => (
            <TicketRow
              key={ticket.id}
              language={language}
              ticket={ticket}
              rowKey={ticket.id}
              href={drawer.editHref(ticket.id)}
              open={() => drawer.edit(ticket.id)}
            />
          ))}
        </List>
      </EventList>
      {opened === null ? null : (
        <TicketDrawer
          key={opened.id}
          language={language}
          api={api}
          pages={`/${language}/organizers/${organizerId}/events/${eventId}`}
          ticket={opened}
          close={drawer.close}
          done={(says) => {
            answered({ says, next: next(opened.id) });
            list.drop([opened.id]);
          }}
        />
      )}
    </Stack>
  );
}
