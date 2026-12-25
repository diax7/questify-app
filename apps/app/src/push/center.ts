import {
  FREE_TEXT_KINDS,
  notificationRoute,
  toLocalInput,
  type Language,
  type NotificationItem,
  type NotificationList,
  type NotificationRoute,
} from "@questify/shared";
import { whenText } from "#src/event/when.ts";

/** The notification center's list logic (P16, FR-1824), apart from the screen so it runs in tests. */

/** The next page's rows after the ones already shown; a row that is already there (the list moved) is not added twice. */
export function appendRows(
  current: readonly NotificationItem[],
  page: readonly NotificationItem[],
): readonly NotificationItem[] {
  const seen = new Set(current.map((row) => row.id));
  return [...current, ...page.filter((row) => !seen.has(row.id))];
}

/** The rows read so far (null until the first page arrives) and the cursor of the next older page (null: none). */
export type CenterList = Readonly<{
  rows: readonly NotificationItem[] | null;
  next: number | null;
}>;

/**
 * The list after the newest page was read again (the screen gained focus): the new first page replaces the old one, and
 * the older pages the player already loaded stay, so coming back from a tapped row does not lose their place. They stay
 * only when the new page overlaps them (their newest row is not newer than the new page's last), which proves nothing
 * sits between the two; when more than a page of messages arrived meanwhile, the new first page is the whole list.
 */
export function mergeFirstPage(current: CenterList, page: NotificationList): CenterList {
  const last = page.items.at(-1);
  const newestHeld = current.rows?.[0];
  const whole = { rows: page.items, next: page.nextBefore };
  if (page.nextBefore === null || last === undefined || current.rows === null) return whole;
  if (newestHeld === undefined || newestHeld.id < last.id) return whole;
  const older = current.rows.filter((row) => row.id < last.id);
  return older.length === 0 ? whole : { rows: [...page.items, ...older], next: current.next };
}

/** The rows with the named ones (or all, with `null`) shown as read. */
export function withRead(
  rows: readonly NotificationItem[],
  ids: readonly number[] | null,
): readonly NotificationItem[] {
  const named = ids === null ? null : new Set(ids);
  return rows.map((row) => (named === null || named.has(row.id) ? { ...row, read: true } : row));
}

/**
 * Where a tap on a row leads: the screen its kind opens, else nowhere (the row is already the message: a promotion
 * shows its opt-out beside it). A tap always marks the row read.
 */
export function rowRoute(row: NotificationItem): NotificationRoute {
  return notificationRoute(row.kind, row.eventId, row.refs);
}

/**
 * The join screen an invitation row's "See the event" opens (ADR-356 (6)): the event's public code, joined by link as
 * the invitation's landing page does; null for any other row.
 */
export function joinRouteOf(
  row: Pick<NotificationItem, "joinCode">,
): Readonly<{ pathname: "/join/[code]"; params: Readonly<{ code: string; via: "link" }> }> | null {
  return row.joinCode === null
    ? null
    : { pathname: "/join/[code]", params: { code: row.joinCode, via: "link" } };
}

/** The kinds that say in a second sentence what a person can do now. */
export const TWO_SENTENCES: ReadonlySet<string> = new Set([
  "data_exported",
  "rank_prize",
  "submission_rejected",
  "username_changed",
]);

/** Cut before the last sentence: only a name in the one before it can have a full stop of its own. */
function sentencesOf(kind: string, body: string): readonly [string, string | null] {
  const end = TWO_SENTENCES.has(kind) ? body.lastIndexOf(". ") + 1 : 0;
  return end === 0 ? [body, null] : [body.slice(0, end), body.slice(end + 1)];
}

/**
 * A message as the list says it: what happened first, in one sentence, with what can be done now under it, and the event
 * it is from, unless the sentence names it already. What an organizer wrote (`own`) keeps its own title with its text
 * under it; the list does not say which event that is from.
 */
export function wordsOf({
  kind,
  title,
  body,
}: Pick<NotificationItem, "kind" | "title" | "body">): Readonly<{
  said: string;
  more: string | null;
  from: string | null;
  own: boolean;
}> {
  if (FREE_TEXT_KINDS.includes(kind)) return { said: title, more: body, from: null, own: true };
  const [said, more] = sentencesOf(kind, body);
  return { said, more, from: said.includes(title) ? null : title, own: false };
}

/** The part of the list a message stands in, by the day it came on in the phone's own time zone. */
export type Day = "today" | "yesterday" | "earlier";

/** The calendar day of an instant in a zone, or null for a time that cannot be read. */
function dayOf(instant: string | number, zone: string): string | null {
  const at = new Date(instant);
  return Number.isNaN(at.getTime()) ? null : toLocalInput(at, zone).slice(0, 10);
}

/** The day before a calendar day, whatever the clocks did in between. */
const dayBefore = (day: string): string =>
  new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

/** The messages by day, in the order they came in; a day without one is left out. */
export function byDay(
  rows: readonly NotificationItem[],
  now: number,
  zone: string,
): readonly Readonly<{ day: Day; rows: readonly NotificationItem[] }>[] {
  const today = dayOf(now, zone) ?? "";
  const yesterday = dayBefore(today);
  const dayFor = (row: NotificationItem): Day => {
    const came = dayOf(row.createdAt, zone);
    // A phone whose clock is a little behind the server's: what came "tomorrow" came just now.
    if (came !== null && came >= today) return "today";
    return came === yesterday ? "yesterday" : "earlier";
  };
  return (["today", "yesterday", "earlier"] as const).flatMap((day) => {
    const those = rows.filter((row) => dayFor(row) === day);
    return those.length === 0 ? [] : [{ day, rows: those }];
  });
}

/**
 * When a message came, beside its day: the time alone under Today and Yesterday, the day with it further back. Empty when
 * the time cannot be read, so a row never shows "Invalid Date".
 */
export function cameAt(
  createdAt: string,
  day: Day,
  now: number,
  zone: string,
  language: Language,
): string {
  if (dayOf(createdAt, zone) === null) return "";
  return day === "earlier"
    ? whenText(createdAt, now, zone, language)
    : toLocalInput(new Date(createdAt), zone).slice(11);
}
