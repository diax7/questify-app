import {
  EVENT_TICKET_KINDS,
  TICKET_TEXT_MAX,
  type Language,
  type MessageKey,
  type TicketKind,
} from "@questify/shared";
import type { WebArtName } from "#src/lib/art-names.ts";
import { isRecord } from "#src/lib/is-record.ts";
import { translatorFor } from "#src/lib/language.ts";
import { handleIn } from "#src/lib/players.ts";
import { staffShown } from "#src/lib/support-label.ts";
import type { Page } from "#src/lib/use-pages.ts";

export type TicketTab = "open" | "with_questify" | "closed";

/** The Help desk page's tabs, in order: what waits first, then what Questify holds (T-312). */
export const TABS: readonly TicketTab[] = ["open", "with_questify", "closed"];

export const TAB_KEYS: Readonly<Record<TicketTab, MessageKey>> = {
  open: "studio.list.open",
  with_questify: "inbox.withQuestify",
  closed: "flags.closed",
};

/** One request of `GET …/events/{id}/tickets` (T-310, T-312). */
export type TeamTicket = Readonly<{
  id: string;
  kind: TicketKind;
  /** The request's photo through a 5-minute signed URL (T-301b); absent or null without one. */
  photoUrl?: string | null;
  quest: Readonly<{ id: string; title: Readonly<{ ar: string | null; en: string | null }> }> | null;
  enrollmentId: string | null;
  /** Null for a deleted account. */
  username: string | null;
  /** The character they wear. */
  avatar: string;
  /** The frame around it, null when none is worn; an API from before 0256 leaves it out. */
  frame?: string | null;
  text: string;
  marked: boolean;
  status: "open" | "closed";
  outcome: "answered" | "solved" | null;
  reply: string | null;
  /** Questify's answers are `admin` with no name: the team never sees an admin's email. */
  answeredBy: Readonly<{
    kind: "operator" | "staff" | "admin";
    name: string | null;
    deleted: boolean;
  }> | null;
  createdAt: string;
  closedAt: string | null;
  queue: "event" | "questify";
  reported: Readonly<{ enrollmentId: string; username: string | null }> | null;
  escalation: Readonly<{ at: string; note: string; by: string | null }> | null;
  returned: Readonly<{ at: string; note: string }> | null;
}>;

export type TicketPage = Readonly<{
  tickets: TeamTicket[];
  nextCursor: string | null;
  counts: Readonly<{
    open: number;
    withQuestify: number;
    closed: number;
    waitingByKind: Readonly<Partial<Record<TicketKind, number>>>;
  }>;
}>;

/** Whether the event's own team can still answer it: open, and not passed on to Questify. */
export const isWaiting = (ticket: Pick<TeamTicket, "status" | "queue">): boolean =>
  ticket.status === "open" && ticket.queue === "event";

/** A tab's count from the page's counts. */
export const tabCount = (counts: TicketPage["counts"] | null, tab: TicketTab): number =>
  counts === null ? 0 : tab === "with_questify" ? counts.withQuestify : counts[tab];

const KIND_ART: Readonly<Record<TicketKind, WebArtName>> = {
  question: "help-question",
  problem: "help-problem",
  prize: "help-prize",
  report_player: "help-report",
  app_problem: "help-app",
  suggestion: "help-question",
};

/** The app's own picture of a kind of request. */
export const kindArt = (kind: TicketKind): WebArtName => KIND_ART[kind];

const KIND_KEYS: Readonly<Record<TicketKind, MessageKey>> = {
  question: "help.kind.question",
  problem: "help.kind.problem",
  prize: "tickets.kind.prize",
  report_player: "tickets.kind.report",
  app_problem: "tickets.kind.app",
  suggestion: "tickets.kind.suggestion",
};

export const kindKey = (kind: TicketKind): MessageKey => KIND_KEYS[kind];

/** Where a request stands, in the player's own words for it. */
export function outcomeKey(ticket: Pick<TeamTicket, "status" | "outcome">): MessageKey {
  if (ticket.status === "open") {
    return "help.status.open";
  }
  return ticket.outcome === "solved" ? "help.status.solved" : "help.status.answered";
}

/**
 * "Answered by …" (or "Closed by …" when solved): an operator's @username or a staff email; "Deleted account" once
 * erased; "the Questify team" for Questify's, never a person.
 */
export function answeredByLine(
  ticket: Pick<TeamTicket, "answeredBy" | "outcome">,
  language: Language,
): string | null {
  const by = ticket.answeredBy;
  if (by === null) {
    return null;
  }
  const t = translatorFor(language);
  if (by.kind === "admin") {
    return t(
      ticket.outcome === "solved" ? "tickets.closedByQuestify" : "tickets.answeredByQuestify",
    );
  }
  const name =
    by.deleted || by.name === null
      ? t("tickets.deletedAccount")
      : by.kind === "operator"
        ? handleIn(by.name, language)
        : staffShown(by.name, language);
  return t(ticket.outcome === "solved" ? "tickets.closedBy" : "tickets.answeredBy", { name });
}

/** The reported member's line: their @username, or "a deleted account". */
export function reportedLine(
  ticket: Pick<TeamTicket, "reported">,
  language: Language,
): string | null {
  if (ticket.reported === null) {
    return null;
  }
  const t = translatorFor(language);
  return ticket.reported.username === null
    ? t("tickets.reportedDeleted")
    : t("liveOps.reported", { name: handleIn(ticket.reported.username, language) });
}

/** A reply of 1 to 1000 characters after trimming, as the server checks. */
export const canReply = (reply: string): boolean => {
  const length = reply.trim().length;
  return length >= 1 && length <= TICKET_TEXT_MAX;
};

/** One answer of the list, as a page of it; undefined for another shape. */
export function readTickets(body: unknown): Page<TeamTicket, TicketPage["counts"]> | undefined {
  if (!isRecord(body) || !Array.isArray(body["tickets"]) || !isRecord(body["counts"])) {
    return undefined;
  }
  const page = body as TicketPage;
  return { rows: page.tickets, next: page.nextCursor, extra: page.counts };
}

/** The page's query: one tab, one kind or all, from a cursor. */
export function ticketQuery(
  tab: TicketTab,
  kind: TicketKind | null,
  cursor: string | null,
): string {
  const parts = [`status=${tab}`];
  if (kind !== null) {
    parts.push(`kind=${kind}`);
  }
  if (cursor !== null) {
    parts.push(`cursor=${encodeURIComponent(cursor)}`);
  }
  return `?${parts.join("&")}`;
}

/**
 * The Help desk's first tab and kind from its address (`?status=open&kind=prize`, the links the Inbox's counts open).
 * Anything that is not a tab or an event kind is left out: the page opens on Open, all kinds.
 */
export function filtersFromQuery(
  query: Readonly<{ status?: string | undefined; kind?: string | undefined }>,
): Readonly<{ tab: TicketTab; kind: TicketKind | null }> {
  const tab = TABS.find((name) => name === query.status) ?? "open";
  const kind = EVENT_TICKET_KINDS.find((name) => name === query.kind) ?? null;
  return { tab, kind };
}
