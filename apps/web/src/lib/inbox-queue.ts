import type { MessageKey } from "@questify/shared";
import type { FlagLine } from "#src/lib/flags.ts";
import type { JoinRequest } from "#src/lib/join-requests.ts";
import type { QueueItem } from "#src/lib/submissions.ts";
import type { TeamTicket } from "#src/lib/tickets.ts";

/** How many of a kind the queue shows; the kind's own page has the rest. */
export const QUEUE_ROWS = 20;

/** What was read of one kind: its rows, where the next ones start, and how many there are in all, when that is known. */
type Listed<Row> = Readonly<{
  rows: readonly Row[];
  next: string | null;
  total?: number | undefined;
}>;

export type QueueLists = Readonly<{
  tickets: Listed<TeamTicket>;
  requests: Listed<JoinRequest>;
  flags: Listed<FlagLine>;
  submissions: Listed<QueueItem>;
}>;

/** One line of the queue. `key` names it in the address, and across the kinds, which count their ids apart. */
export type QueueEntry =
  | Readonly<{ kind: "ticket"; key: string; item: TeamTicket }>
  | Readonly<{ kind: "request"; key: string; item: JoinRequest }>
  | Readonly<{ kind: "flag"; key: string; item: FlagLine }>
  | Readonly<{ kind: "submission"; key: string; item: QueueItem }>;

type Kind = QueueEntry["kind"];

/** Everything of one kind that waits, under a heading of its own. */
export type QueueGroup = Readonly<{
  kind: Kind;
  title: MessageKey;
  /** The kind's own page. */
  page: string;
  entries: readonly QueueEntry[];
  /** How many wait in the event; undefined when only a part of them was read and nobody said how many there are. */
  count: number | undefined;
  /** When the one that has waited longest came; null when nobody can tell from what was read. */
  oldest: string | null;
  /** Whether more wait than stand here. */
  more: boolean;
}>;

const GROUPS: Readonly<Record<Kind, Readonly<{ title: MessageKey; page: string }>>> = {
  ticket: { title: "studio.menu.support", page: "/help" },
  request: { title: "requests.title", page: "/players" },
  flag: { title: "studio.menu.flagged", page: "/flags" },
  submission: { title: "submissions.title", page: "/submissions" },
};

const entriesOf = <K extends Kind, Row extends Readonly<{ id: string }>>(
  kind: K,
  rows: readonly Row[],
) => rows.slice(0, QUEUE_ROWS).map((item) => ({ kind, key: `${kind}-${item.id}`, item }));

function groupOf(
  kind: Kind,
  { rows, next, total }: Listed<unknown>,
  entries: readonly QueueEntry[],
  since: ReadonlyArray<string | null>,
): QueueGroup {
  return {
    kind,
    ...GROUPS[kind],
    entries,
    // Rows that were all read are counted themselves: an answer takes its row away before any number is read again.
    count: next === null ? rows.length : total,
    oldest: since.flatMap((at) => at ?? []).toSorted()[0] ?? null,
    more: next !== null || rows.length > entries.length,
  };
}

/** Somebody at the prize desk is standing there: their requests come before the other ones. */
const prizesFirst = (rows: readonly TeamTicket[]): readonly TeamTicket[] => [
  ...rows.filter(({ kind }) => kind === "prize"),
  ...rows.filter(({ kind }) => kind !== "prize"),
];

/** The API lists the cases newest first. */
const oldestFirst = (rows: readonly FlagLine[]): readonly FlagLine[] =>
  rows.toSorted((one, other) => (one.raisedAt ?? "").localeCompare(other.raisedAt ?? ""));

/**
 * Everything that waits for the team as one queue (OD-44, FR-1825), kind by kind: help with prize problems first, who asks
 * to join, flagged cases, submissions; the oldest first inside each. A kind of which nothing waits is left out.
 */
export const queueGroups = ({
  tickets,
  requests,
  flags,
  submissions,
}: QueueLists): readonly QueueGroup[] =>
  [
    groupOf(
      "ticket",
      tickets,
      entriesOf("ticket", prizesFirst(tickets.rows)),
      tickets.rows.map(({ createdAt }) => createdAt),
    ),
    groupOf(
      "request",
      requests,
      entriesOf("request", requests.rows),
      requests.rows.map(({ requestedAt }) => requestedAt),
    ),
    groupOf(
      "flag",
      flags,
      entriesOf("flag", oldestFirst(flags.rows)),
      // The oldest case is on the last page.
      flags.next === null ? flags.rows.map(({ raisedAt }) => raisedAt) : [],
    ),
    groupOf(
      "submission",
      submissions,
      entriesOf("submission", submissions.rows),
      submissions.rows.map(({ createdAt }) => createdAt),
    ),
  ].filter(({ entries, more }) => entries.length > 0 || more);
