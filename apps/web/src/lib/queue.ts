import type { Inbox } from "@questify/shared";
import type { ControlView } from "#src/lib/control-room.ts";
import { readFlags, type FlagLine } from "#src/lib/flags.ts";
import { readRequests, type JoinRequest } from "#src/lib/join-requests.ts";
import { inboxCount, queueOf, type QueueRead, type QueueRow } from "#src/lib/overview.ts";
import { readSubmissions, type QueueItem } from "#src/lib/submissions.ts";
import { readTickets, type TeamTicket } from "#src/lib/tickets.ts";

/**
 * "Needs you" on the event's own page: the first rows of its Inbox. Each one carries the thing itself, so it looks and
 * opens as it does on its own page.
 */

type Holds =
  | Readonly<{ kind: "prize" | "request"; ticket: TeamTicket }>
  | Readonly<{ kind: "join"; request: JoinRequest }>
  | Readonly<{ kind: "submission"; item: QueueItem }>
  | Readonly<{ kind: "flag"; flag: FlagLine }>;

export type QueueLine = QueueRow & Holds;

/** The players and their limit, once the event is full (FR-1021). */
export type Full = Readonly<{ players: number; limit: number }>;

/** Whether nobody else fits; null while somebody does, and while the live numbers are not there. */
export function fullOf(view: ControlView | null): Full | null {
  if (view === null || view.limit === null || view.counts.players < view.limit) {
    return null;
  }
  return { players: view.counts.players, limit: view.limit };
}

/** Two lists may use the same id, so a row's own says which list it is from. */
export const lineId = (kind: QueueRow["kind"], id: string): string => `${kind}-${id}`;

const ticketsIn = (body: unknown, kind: "prize" | "request"): readonly QueueLine[] =>
  (readTickets(body)?.rows ?? [])
    .filter((ticket) => (ticket.kind === "prize") === (kind === "prize"))
    .map((ticket) => ({ id: lineId(kind, ticket.id), kind, at: ticket.createdAt, ticket }));

const READERS: Readonly<Record<QueueRead["kind"], (body: unknown) => readonly QueueLine[]>> = {
  prize: (body) => ticketsIn(body, "prize"),
  request: (body) => ticketsIn(body, "request"),
  join: (body) =>
    (readRequests(body)?.rows ?? []).map((request) => ({
      id: lineId("join", request.id),
      kind: "join",
      at: request.requestedAt,
      request,
    })),
  submission: (body) =>
    (readSubmissions(body)?.rows ?? []).map((item) => ({
      id: lineId("submission", item.id),
      kind: "submission",
      at: item.createdAt,
      item,
    })),
  flag: (body) =>
    (readFlags(body)?.rows ?? []).map((flag) => ({
      id: lineId("flag", flag.id),
      kind: "flag",
      at: flag.raisedAt,
      flag,
    })),
};

/**
 * The queue's rows from one answer, the oldest first and no more than there is room for. An answer of another shape gives
 * no rows, so one list that changed never empties the others.
 */
export const linesOf = ({ kind, room }: QueueRead, body: unknown): readonly QueueLine[] =>
  READERS[kind](body)
    .toSorted((one, other) => (one.at ?? "").localeCompare(other.at ?? ""))
    .slice(0, room);

/** One of the queue's lists, and what the API answered. `ok` is false when the list could not be read. */
export type QueueAnswer = Readonly<{ read: QueueRead; ok: boolean; body: unknown }>;

/**
 * The first rows of the Inbox and its own number. Undefined when no row came and a list could not be read: that is a
 * failure, and never "all clear". Lists that are empty by now were dealt with since the count was taken.
 */
export function queueFrom(
  inbox: Inbox,
  answers: readonly QueueAnswer[],
  rows: number,
): Readonly<{ lines: readonly QueueLine[]; count: number }> | undefined {
  const lines = queueOf(
    answers.flatMap(({ read, body }) => linesOf(read, body)),
    rows,
  );
  if (lines.length > 0) {
    return { lines, count: inboxCount(inbox) };
  }
  return answers.some(({ ok }) => !ok) ? undefined : { lines, count: 0 };
}
