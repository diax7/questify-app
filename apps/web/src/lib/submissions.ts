import {
  REJECTION_REASONS,
  REJECTION_WORDS,
  type MessageKey,
  type RejectionReason,
} from "@questify/shared";
import { isRecord } from "#src/lib/is-record.ts";
import type { Page } from "#src/lib/use-pages.ts";

export type QueueFilter = "pending" | "unseen" | "marked" | "done";

/** The queue's tabs, in order: what waits first. */
export const FILTERS: readonly QueueFilter[] = ["pending", "unseen", "marked", "done"];

export type SubmissionStatus = "pending" | "approved" | "rejected" | "removed";

/** One item of `GET …/events/{id}/submissions` (T-301). */
export type QueueItem = Readonly<{
  id: string;
  questId: string;
  questTitle: Readonly<{ ar: string | null; en: string | null }>;
  enrollmentId: string;
  /** Null for a deleted account. */
  username: string | null;
  /** The character they wear. */
  avatar: string;
  /** The frame around it, null when none is worn; an API from before 0256 leaves it out. */
  frame?: string | null;
  /** Null once the account is deleted, and for a photo sent with no caption. */
  text: string | null;
  /** A photo submission (T-301b): its 5-minute signed URL, null once deleted; absent from an older API. */
  kind?: "text" | "photo";
  photoUrl?: string | null;
  /** The same photo 400 px wide, for its place in a list: it runs out with the photo's own; absent from an older API. */
  photoSmallUrl?: string | null;
  /** When the signed URL runs out (ISO time). */
  photoExpiresAt?: string | null;
  photoGone?: boolean;
  /** The player allowed this photo on the event's screen (T-504b); absent from an older API. */
  onScreen?: boolean;
  points: number;
  status: SubmissionStatus;
  auto: boolean;
  marked: boolean;
  reason: string | null;
  /** Which of the usual reasons it was, so everybody reads it in their own language; null for words of the team's own. */
  reasonKey?: string | null;
  reasonSystem: boolean;
  /** Whether the quest takes another one after a rejection; without that a rejection is final. */
  resubmit?: boolean;
  createdAt: string;
  reviewedAt: string | null;
  seenAt: string | null;
}>;

const STATUS_KEYS: Readonly<Record<SubmissionStatus, MessageKey>> = {
  pending: "submissions.status.pending",
  approved: "submissions.status.approved",
  rejected: "submissions.status.rejected",
  removed: "submissions.status.removed",
};

export const statusKey = (status: SubmissionStatus): MessageKey => STATUS_KEYS[status];

/** Whether it approved itself and nobody in the team has read it yet (ADR-187). */
export const isUnread = (item: Pick<QueueItem, "auto" | "status" | "seenAt">): boolean =>
  item.auto && item.status === "approved" && item.seenAt === null;

const FILTER_KEYS: Readonly<Record<QueueFilter, MessageKey>> = {
  pending: "studio.review.waiting",
  unseen: "studio.review.auto",
  marked: "studio.review.words",
  done: "studio.review.done",
};

/** What a queue is called on its chip. */
export const filterKey = (filter: QueueFilter): MessageKey => FILTER_KEYS[filter];

/** The queue an address names (`?show=unseen`); the waiting ones for anything else. */
export const filterFrom = (show: string): QueueFilter =>
  FILTERS.find((name) => name === show) ?? "pending";

/** How long before its end a photo's link counts as run out: it still has to load. */
const PHOTO_AHEAD_MS = 15_000;

/** The API marks at most this many as read in one call. */
export const SEEN_MOST = 100;

/** A rejection's or a removal's reason has at most this many characters (the player sees it). */
export const REASON_MAX = 300;

type Words = (key: MessageKey) => string;

/** Why an answer is usually not accepted, in the words of the page. */
export const usualReasons = (t: Words): readonly string[] =>
  REJECTION_REASONS.map((reason) => t(REJECTION_WORDS[reason]));

/** What a rejection sends: its words, and with a usual reason the key every player's app has words of its own for. */
export function rejectionOf(
  reason: string,
  t: Words,
): Readonly<{ decision: "reject"; reason: string; reasonKey?: RejectionReason }> {
  const usual = REJECTION_REASONS.find((key) => t(REJECTION_WORDS[key]) === reason);
  return { decision: "reject", reason, ...(usual === undefined ? {} : { reasonKey: usual }) };
}

/** The reason as the reader of the page understands it: a usual one in its language, any other as it was written. */
export function reasonIn(
  { reason, reasonKey }: Pick<QueueItem, "reason" | "reasonKey">,
  t: Words,
): string | null {
  const usual = REJECTION_REASONS.find((key) => key === reasonKey);
  return usual === undefined ? reason : t(REJECTION_WORDS[usual]);
}

/** One answer of the queue, as a page of it; undefined for another shape. */
export function readSubmissions(body: unknown): Page<QueueItem, null> | undefined {
  if (!isRecord(body) || !Array.isArray(body["submissions"])) {
    return undefined;
  }
  const page = body as { submissions: QueueItem[]; nextCursor: string | null };
  return { rows: page.submissions, next: page.nextCursor, extra: null };
}

/**
 * Whether the link of an item's photo has run out, or is about to: a link lasts 5 minutes, and a list that is not read
 * again by itself (more rows than one answer holds) keeps its old ones.
 */
export function photoRanOut(
  item: Pick<QueueItem, "photoUrl" | "photoExpiresAt">,
  now: number,
): boolean {
  const ends = typeof item.photoExpiresAt === "string" ? Date.parse(item.photoExpiresAt) : NaN;
  return typeof item.photoUrl === "string" && ends - now < PHOTO_AHEAD_MS;
}
