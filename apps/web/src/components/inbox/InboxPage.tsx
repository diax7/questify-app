"use client";

import { formatNumber, type Language } from "@questify/shared";
import type { ReactNode } from "react";
import { Ago } from "#src/components/inbox/Ago.tsx";
import { AllClear } from "#src/components/inbox/AllClear.tsx";
import { FlagDrawer } from "#src/components/inbox/FlagDrawer.tsx";
import { FlagRow } from "#src/components/inbox/FlagsPage.tsx";
import { TicketRow } from "#src/components/inbox/HelpPage.tsx";
import {
  AcceptAll,
  RequestRow,
  useAcceptAll,
  useRequestAnswers,
  type AcceptingAll,
  type RequestAnswers,
} from "#src/components/inbox/JoinRequests.tsx";
import { SubmissionDrawer } from "#src/components/inbox/SubmissionDrawer.tsx";
import { SubmissionRow } from "#src/components/inbox/SubmissionsPage.tsx";
import { TicketDrawer } from "#src/components/inbox/TicketDrawer.tsx";
import { useAnswered, useNext } from "#src/components/inbox/use-answered.ts";
import { useDropDeadLink, useOpened } from "#src/components/inbox/use-opened.ts";
import { useWaits } from "#src/components/organizer/EventScope.tsx";
import { PagePart } from "#src/components/organizer/PagePart.tsx";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { clockIn } from "#src/lib/clock.ts";
import { readFlags } from "#src/lib/flags.ts";
import { queueGroups, type QueueEntry, type QueueGroup } from "#src/lib/inbox-queue.ts";
import { readRequests } from "#src/lib/join-requests.ts";
import { readSubmissions } from "#src/lib/submissions.ts";
import { readTickets, tabCount } from "#src/lib/tickets.ts";
import { PAGE_MOST, usePages, type Pages } from "#src/lib/use-pages.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Failed } from "#src/ui/Failed.tsx";
import { Late } from "#src/ui/Late.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { Skeleton } from "#src/ui/Skeleton.tsx";

const rowsOf = <Row, Extra>(pages: Pages<Row, Extra>): readonly Row[] =>
  pages.kind === "ready" ? pages.rows : [];

/** What was read of one kind, with how many there are in the event. */
const listed = <Row, Extra>(pages: Pages<Row, Extra>, total: number | undefined) =>
  pages.kind === "ready"
    ? { rows: pages.rows, next: pages.next, total }
    : { rows: [], next: null, total };

/**
 * The four lists behind the queue, each the one its own page reads. The two whose order is changed here are read as far
 * as one answer goes, so the first row is the right one.
 */
function useQueue(api: string) {
  const waits = useWaits();
  const tickets = usePages({
    path: `${api}/tickets?status=open`,
    read: readTickets,
    under: api,
    least: PAGE_MOST,
  });
  const requests = usePages({ path: `${api}/join-requests`, read: readRequests, under: api });
  const submissions = usePages({
    path: `${api}/submissions?filter=pending`,
    read: readSubmissions,
    under: api,
  });
  const flags = usePages({
    path: `${api}/flags?status=open`,
    read: readFlags,
    under: api,
    least: PAGE_MOST,
  });
  const lists = [tickets, requests, submissions, flags] as const;
  const failed = lists.filter(({ pages }) => pages.kind === "failed");
  const late = lists.flatMap(({ pages }) =>
    pages.kind === "ready" && pages.late ? [pages.at.getTime()] : [],
  );
  const open = tickets.extra === undefined ? undefined : tabCount(tickets.extra, "open");
  const groups = queueGroups({
    tickets: listed(tickets.pages, open),
    requests: listed(requests.pages, requests.extra?.pending),
    submissions: listed(submissions.pages, waits["submissions"]),
    flags: listed(flags.pages, waits["flags"]),
  });
  return {
    tickets,
    requests,
    submissions,
    flags,
    groups,
    entries: groups.flatMap(({ entries }) => entries),
    /** Nothing is shown before all four have answered: a list that comes late would push the others down. */
    loading: lists.some(({ pages }) => pages.kind === "loading"),
    failed: failed.length > 0,
    /** The oldest moment among the lists a newer answer did not come for. */
    lateSince: late.length === 0 ? null : new Date(Math.min(...late)),
    again: () => lists.forEach((list) => void list.reload()),
  };
}

type Queue = ReturnType<typeof useQueue>;

type RowProps = Readonly<{
  language: Language;
  pages: string;
  drawer: ReturnType<typeof useDrawerAddress>;
  answers: RequestAnswers;
}>;

/** One line of the queue, drawn as on the page of its kind. */
function QueueRow({
  language,
  pages,
  drawer,
  answers,
  entry,
}: RowProps & Readonly<{ entry: QueueEntry }>) {
  const { key } = entry;
  const opens = { rowKey: key, href: drawer.editHref(key), open: () => drawer.edit(key) };
  switch (entry.kind) {
    case "ticket":
      return <TicketRow language={language} ticket={entry.item} {...opens} />;
    case "request":
      return (
        <RequestRow
          language={language}
          pages={pages}
          request={entry.item}
          rowKey={key}
          answers={answers}
        />
      );
    case "submission":
      return <SubmissionRow language={language} item={entry.item} {...opens} />;
    case "flag":
      return <FlagRow language={language} line={entry.item} {...opens} />;
  }
}

/** One kind of what waits: its name with how many there are, since when the oldest has waited, and its rows. */
function QueuePart({
  group: { kind, title: name, page, entries, count, oldest, more },
  all,
  ...row
}: RowProps & Readonly<{ group: QueueGroup; all: AcceptingAll }>) {
  const { language, pages } = row;
  const t = useTranslator(language);
  const title = t(name);
  return (
    <PagePart
      title={title}
      count={count === undefined ? undefined : formatNumber(count, language)}
      aside={
        <>
          {oldest === null ? null : (
            <Ago iso={oldest} language={language} says={(time) => t("liveOps.oldest", { time })} />
          )}
          {kind === "request" && count !== 1 ? <AcceptAll language={language} all={all} /> : null}
        </>
      }
    >
      <List label={title}>
        {entries.map((entry) => (
          <QueueRow key={entry.key} entry={entry} {...row} />
        ))}
        {more ? (
          <ListRow
            language={language}
            icon="next"
            title={t("inbox.viewMoreOf", { title })}
            href={`${pages}${page}`}
          />
        ) : null}
      </List>
    </PagePart>
  );
}

/** What stands around the queue: its shape while it is on the way, how old it is when it stopped renewing, and its end. */
function QueueStates({
  language,
  queue,
  children,
}: Readonly<{ language: Language; queue: Queue; children: ReactNode }>) {
  const t = useTranslator(language);
  const zone = useEventZone();
  if (queue.loading) {
    return <Skeleton label={t("common.loading")} />;
  }
  const none = queue.groups.length === 0;
  return (
    <>
      {queue.lateSince === null ? null : (
        <Late language={language} time={clockIn(queue.lateSince, zone)} retry={queue.again} />
      )}
      {none ? null : children}
      {none && !queue.failed ? <AllClear language={language} /> : null}
      {queue.failed ? <Failed language={language} retry={queue.again} /> : null}
    </>
  );
}

/** The part of a key after its kind; null when it names another kind. */
const idIn = (kind: string, key: string | null): string | null =>
  key?.startsWith(`${kind}-`) === true ? key.slice(kind.length + 1) : null;

/** What the address names, looked up in the lists. A case is read by its id, so any case can be opened. */
function useOpenedEntry(queue: Queue, editing: string | null) {
  const ticket = useOpened(rowsOf(queue.tickets.pages), idIn("ticket", editing));
  const submission = useOpened(rowsOf(queue.submissions.pages), idIn("submission", editing));
  const flagId = idIn("flag", editing);
  const line = rowsOf(queue.flags.pages).find(({ id }) => id === flagId) ?? null;
  const settled = !queue.loading && !queue.failed;
  const nothing = ticket === null && submission === null && flagId === null;
  return { ticket, submission, flagId, line, dead: editing !== null && settled && nothing };
}

/** The request that is open, in the drawer of its kind. */
function QueueDrawer({
  language,
  api,
  pages,
  owner,
  queue,
  editing,
  close,
  answered,
}: Readonly<{
  language: Language;
  api: string;
  pages: string;
  owner: boolean;
  queue: Queue;
  editing: string | null;
  close: () => void;
  answered: (key: string, says: string) => void;
}>) {
  const { ticket, submission, flagId, line, dead } = useOpenedEntry(queue, editing);
  useDropDeadLink(dead, close);
  if (editing === null) {
    return null;
  }
  const common = { language, api, pages, close, done: (says: string) => answered(editing, says) };
  if (ticket !== null) {
    return <TicketDrawer key={editing} {...common} ticket={ticket} />;
  }
  if (submission !== null) {
    return <SubmissionDrawer key={editing} {...common} item={submission} />;
  }
  return flagId === null ? null : (
    <FlagDrawer key={editing} {...common} id={flagId} line={line} owner={owner} />
  );
}

/** The first request that is not about joining: it comes next once everybody who asked has been let in. */
const firstOther = (entries: readonly QueueEntry[]): string | null =>
  entries.find(({ kind }) => kind !== "request")?.key ?? null;

/** What the queue does with an answer: it is said, its row goes at once and the next request takes the focus. */
function useQueueAnswers(queue: Queue, drawer: ReturnType<typeof useDrawerAddress>) {
  const answer = useAnswered(drawer.editing !== null, drawer.close);
  const next = useNext(
    queue.entries.map(({ key }) => key),
    drawer.editing,
  );
  const answered = (key: string, says: string) => {
    answer({ says, next: next(key) });
    queue.tickets.drop([idIn("ticket", key) ?? ""]);
    queue.requests.drop([idIn("request", key) ?? ""]);
    queue.submissions.drop([idIn("submission", key) ?? ""]);
    queue.flags.drop([idIn("flag", key) ?? ""]);
  };
  return { answer, answered };
}

/**
 * The event's Inbox (T-616, FR-1825, OD-44): everything that waits for the team in one queue, kind by kind, each request
 * with its one button and its drawer right here. An answer is said, its row goes and the next one takes the focus, in the
 * next kind when it was the last of its own. Nothing is stored for it: every row is the read of its own page.
 */
export function InboxPage({
  language,
  organizerId,
  eventId,
  owner,
}: Readonly<{ language: Language; organizerId: string; eventId: string; owner: boolean }>) {
  const t = useTranslator(language);
  const api = `/v1/organizers/${organizerId}/events/${eventId}`;
  const pages = `/${language}/organizers/${organizerId}/events/${eventId}`;
  const queue = useQueue(api);
  const drawer = useDrawerAddress();
  const { answer, answered } = useQueueAnswers(queue, drawer);
  const answers = useRequestAnswers(language, api, (id, says) => answered(`request-${id}`, says));
  const all = useAcceptAll(language, api, (says) =>
    answer({ says, next: firstOther(queue.entries) }),
  );
  return (
    <Stack as="section" aria-labelledby="inbox-title">
      <PageHeader titleId="inbox-title" title={t("inbox.title")} />
      <QueueStates language={language} queue={queue}>
        {queue.groups.map((group) => (
          <QueuePart
            key={group.kind}
            language={language}
            pages={pages}
            drawer={drawer}
            answers={answers}
            group={group}
            all={all}
          />
        ))}
      </QueueStates>
      <QueueDrawer
        language={language}
        api={api}
        pages={pages}
        owner={owner}
        queue={queue}
        editing={drawer.editing}
        close={drawer.close}
        answered={answered}
      />
      {all.dialog}
    </Stack>
  );
}
