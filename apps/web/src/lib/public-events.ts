import { publicPicturePath } from "@questify/shared";
import { publicBanner, type Banner } from "#src/lib/banners.ts";
import { isListEvent, type CardEvent } from "#src/lib/event-card.ts";
import { isRecord } from "#src/lib/is-record.ts";

/** An event as the public list shows it (`GET /v1/public/events`): scheduled or live, and open to everyone. */
export type PublicEvent = Omit<CardEvent, "access" | "joinMethods"> &
  Readonly<{ branding?: Readonly<{ banner?: unknown; logo?: unknown }> | null }>;

/** The event's own picture, when the list has the mark of one. */
export const ownPictureOf = ({ joinCode, branding }: PublicEvent): Banner | null =>
  typeof branding?.banner === "string" ? publicBanner(joinCode) : null;

/** The event's emblem, when the list says that there is one. */
export const emblemOf = ({ joinCode, branding }: PublicEvent): string | null =>
  branding?.logo === true ? publicPicturePath(joinCode, "logo") : null;

type Page = Readonly<{ events: readonly PublicEvent[]; next: string | null }>;

/** Checks the list's shape; undefined when the answer is not the expected one. */
export function readPublicEvents(body: unknown): Page | undefined {
  if (!isRecord(body) || !Array.isArray(body["events"]) || !body["events"].every(isListEvent)) {
    return undefined;
  }
  const next = body["nextCursor"];
  return { events: body["events"], next: typeof next === "string" ? next : null };
}

type Request = Readonly<{ apiOrigin: string; timeoutMs?: number; fetchImpl?: typeof fetch }>;

/** The API's own largest page. */
const PAGE = 100;

async function readPage(
  { apiOrigin, timeoutMs = 5000, fetchImpl = fetch }: Request,
  limit: number,
  cursor: string | null,
): Promise<Page | undefined> {
  const query = new URLSearchParams({ limit: String(limit) });
  if (cursor !== null) {
    query.set("cursor", cursor);
  }
  try {
    const response = await fetchImpl(`${apiOrigin}/v1/public/events?${query}`, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });
    return response.ok ? readPublicEvents(await response.json().catch(() => undefined)) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The first `most` events of the public list, the soonest first; undefined when the list could not be read. When a later
 * page fails, the events read before it are the answer.
 */
export async function fetchPublicEvents(
  request: Request,
  most: number,
): Promise<readonly PublicEvent[] | undefined> {
  const found: PublicEvent[] = [];
  let cursor: string | null = null;
  do {
    const page: Page | undefined = await readPage(
      request,
      Math.min(PAGE, most - found.length),
      cursor,
    );
    if (page === undefined) {
      return found.length === 0 ? undefined : found;
    }
    found.push(...page.events);
    cursor = page.next;
  } while (cursor !== null && found.length < most);
  return found;
}

/**
 * Keeps one answer for everyone for a while, so a crowd at the door is one read and never reaches the list's own limit
 * (BE-11). Whoever asks while it is being read waits for the same one. A failed read (undefined) is not kept.
 */
export function forEveryone<T>(
  read: () => Promise<T | undefined>,
  keepMs: number,
  now: () => number = Date.now,
): () => Promise<T | undefined> {
  let kept: Readonly<{ until: number; answer: Promise<T | undefined> }> | null = null;
  return () => {
    if (kept !== null && now() < kept.until) {
      return kept.answer;
    }
    const answer = read();
    const asked = { until: now() + keepMs, answer };
    kept = asked;
    const forget = () => {
      if (kept === asked) {
        kept = null;
      }
    };
    answer.then((value) => (value === undefined ? forget() : undefined), forget);
    return answer;
  };
}
