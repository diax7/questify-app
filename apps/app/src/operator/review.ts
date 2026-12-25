import type { LocalizedText, RejectionReason } from "@questify/shared";
import type { AuthedResult, Session } from "#src/api/session.ts";
import type { Bilingual } from "#src/i18n/text.ts";
import { removedOr, type Common, type Removed } from "#src/operator/answers.ts";

/** One pending submission in the operator's queue (`GET /v1/operator/events/{id}/submissions`, T-301). */
export type ReviewItem = Readonly<{
  id: string;
  questTitle: Bilingual;
  username: string | null;
  avatar: string;
  text: string | null;
  points: number;
  /** A word-list hit (FR-1628): read it carefully. */
  marked: boolean;
  /** The photo's signed read for 5 minutes (T-301b); null for a text submission or an older API. */
  photoUrl: string | null;
  /** The quest takes one answer only (ADR-085): whoever is rejected cannot send another. */
  final: boolean;
  /** The server keeps a usual reason by its key too, so every player reads it in their own language. */
  keyed: boolean;
}>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const nullableText = (value: unknown) => value === null || typeof value === "string";

/** A quest title with both languages as text or null. */
export const isTitle = (value: unknown): boolean =>
  isRecord(value) && nullableText(value["ar"]) && nullableText(value["en"]);

const isItem = (value: unknown): value is Record<string, unknown> =>
  isRecord(value) &&
  typeof value["id"] === "string" &&
  isTitle(value["questTitle"]) &&
  nullableText(value["username"]) &&
  typeof value["avatar"] === "string" &&
  nullableText(value["text"]) &&
  typeof value["points"] === "number" &&
  typeof value["marked"] === "boolean";

/** Reads the queue; anything malformed reads as nothing, so the screen shows a load failure instead of a guess. */
export function reviewQueueOf(body: unknown): ReviewItem[] | undefined {
  if (
    !isRecord(body) ||
    !Array.isArray(body["submissions"]) ||
    !body["submissions"].every(isItem)
  ) {
    return undefined;
  }
  return (body["submissions"] as Record<string, unknown>[]).map((item) => ({
    id: item["id"] as string,
    questTitle: item["questTitle"] as Bilingual,
    username: item["username"] as string | null,
    avatar: item["avatar"] as string,
    text: item["text"] as string | null,
    points: item["points"] as number,
    marked: item["marked"] as boolean,
    photoUrl: typeof item["photoUrl"] === "string" ? item["photoUrl"] : null,
    final: item["resubmit"] === false,
    keyed: "reasonKey" in item,
  }));
}

export type ReviewAnswer =
  | Readonly<{ kind: "done" }>
  /** Someone else reviewed it first, or it is gone: move on to the next one. */
  | Readonly<{ kind: "gone"; message: LocalizedText | null }>
  | Removed
  | Common;

const MOVED_ON = new Set(["already_reviewed", "not_found", "not_approvable"]);

export function reviewAnswer(answer: AuthedResult): ReviewAnswer {
  if (answer.kind === "ok") return { kind: "done" };
  if (answer.kind === "error" && MOVED_ON.has(answer.code)) {
    return { kind: "gone", message: answer.message };
  }
  return removedOr(answer);
}

/** The queue with one submission moved to the front (the one the Inbox opened); unchanged when it is not there. */
export function firstOf(queue: readonly ReviewItem[], id: string | undefined): ReviewItem[] {
  const picked = queue.find((item) => item.id === id);
  return picked === undefined ? [...queue] : [picked, ...queue.filter((item) => item !== picked)];
}

/** A rejection needs a reason of 1 to 300 characters (FR-325); an approval none. */
export const canReject = (reason: string): boolean => {
  const length = reason.trim().length;
  return length >= 1 && length <= 300;
};

/** The oldest answers that wait, and whether there are more behind them. */
export type ReviewQueue = Readonly<{
  kind: "queue";
  items: readonly ReviewItem[];
  more: boolean;
}>;

/** How far the queue is read for one answer: the Inbox may have opened one that is not among the oldest. */
const PAGES = 4;

export async function fetchReviewQueue(
  session: Pick<Session, "request">,
  eventId: string,
  asked?: string,
): Promise<ReviewQueue | Removed | Common> {
  const path = `/v1/operator/events/${encodeURIComponent(eventId)}/submissions`;
  const items: ReviewItem[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < PAGES; page += 1) {
    const answer = await session.request({
      method: "GET",
      path: cursor === null ? path : `${path}?cursor=${encodeURIComponent(cursor)}`,
    });
    if (answer.kind !== "ok") return removedOr(answer);
    const read = reviewQueueOf(answer.body);
    if (read === undefined) return { kind: "network" };
    items.push(...read);
    cursor = nextOf(answer.body);
    if (cursor === null || asked === undefined || items.some(({ id }) => id === asked)) break;
  }
  return { kind: "queue", items: firstOf(items, asked), more: cursor !== null };
}

const nextOf = (body: unknown): string | null =>
  isRecord(body) && typeof body["nextCursor"] === "string" ? body["nextCursor"] : null;

/**
 * What is on the table: the answer that is looked at, the one after it, and how many wait. The one that is looked at
 * keeps its place whatever the server says meanwhile, so a tap never lands on another one; only when the server `refused`
 * a decision on it and lists it no more does it make room. What was dealt with here does not come back with a read that
 * was already on its way.
 */
export function tableOf(
  items: readonly ReviewItem[],
  handled: ReadonlySet<string>,
  held: ReviewItem | null,
  refused: string | null,
): Readonly<{ current: ReviewItem | null; next: ReviewItem | null; waiting: number }> {
  const left = items.filter(({ id }) => !handled.has(id));
  const taken = held !== null && held.id === refused && !left.some(({ id }) => id === refused);
  const current = (taken ? null : held) ?? left[0] ?? null;
  const rest = left.filter(({ id }) => id !== current?.id);
  return { current, next: rest[0] ?? null, waiting: rest.length + (current === null ? 0 : 1) };
}

export async function sendReview(
  session: Pick<Session, "request">,
  request: Readonly<{
    eventId: string;
    submissionId: string;
    decision: "approve" | "reject";
    reason: string;
    /** Which usual reason those words are, for a server that keeps it. */
    reasonKey?: RejectionReason | undefined;
    key: string;
  }>,
): Promise<ReviewAnswer> {
  const { decision, reasonKey } = request;
  const why = { reason: request.reason.trim(), ...(reasonKey === undefined ? {} : { reasonKey }) };
  return reviewAnswer(
    await session.request({
      method: "POST",
      path: `/v1/operator/events/${encodeURIComponent(request.eventId)}/submissions/${encodeURIComponent(request.submissionId)}/review`,
      body: decision === "approve" ? { decision } : { decision, ...why },
      headers: { "idempotency-key": request.key },
    }),
  );
}
