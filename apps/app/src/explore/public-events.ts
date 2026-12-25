import type { ApiRequest, ApiResult } from "#src/api/client.ts";
import { ownPicture } from "#src/home/own-picture.ts";
import type { Bilingual } from "#src/i18n/text.ts";
import { isText } from "#src/operator/operator-api.ts";

/** A public event as the list shows it: what it is called, where and when it is, and where its picture is. */
export type ListedEvent = Readonly<{
  id: string;
  joinCode: string;
  name: Bilingual;
  venue: Bilingual;
  timezone: string;
  startsAt: string | null;
  endsAt: string | null;
  statusNow: string;
  /** Null for one without a picture of its own, and from a server that does not say. */
  banner: string | null;
}>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const textOr = <T>(value: unknown, other: T): string | T =>
  typeof value === "string" ? value : other;

function listedEvent(row: unknown): ListedEvent | undefined {
  if (!isRecord(row) || !isText(row["name"])) return undefined;
  const { id, joinCode, name } = row;
  if (typeof id !== "string" || typeof joinCode !== "string") return undefined;
  return {
    id,
    joinCode,
    name,
    venue: isText(row["venue"]) ? row["venue"] : { ar: null, en: null },
    timezone: textOr(row["timezone"], "Asia/Riyadh"),
    startsAt: textOr(row["startsAt"], null),
    endsAt: textOr(row["endsAt"], null),
    statusNow: textOr(row["statusNow"], "scheduled"),
    banner: ownPicture(joinCode, row["branding"]),
  };
}

/** The listed events that can be shown and opened; an entry of another shape is left out. */
export const listedEvents = (value: unknown): ListedEvent[] =>
  Array.isArray(value) ? value.flatMap((row) => listedEvent(row) ?? []) : [];

export type PublicPage =
  | Readonly<{ kind: "page"; events: ListedEvent[]; next: string | null }>
  | Readonly<{ kind: "failed" }>;

/**
 * One page of `GET /v1/public/events` (FR-104). The cursor is opaque (API.md): sent back as it came; a stale one
 * starts again from the first page. A failed read is not an empty list.
 */
export async function fetchPublicPage(
  client: Readonly<{ request: (request: ApiRequest) => Promise<ApiResult> }>,
  cursor: string | null,
): Promise<PublicPage> {
  const path =
    cursor === null
      ? "/v1/public/events"
      : `/v1/public/events?cursor=${encodeURIComponent(cursor)}`;
  const answer = await client.request({ method: "GET", path });
  if (answer.kind !== "ok" || typeof answer.body !== "object" || answer.body === null) {
    return { kind: "failed" };
  }
  const body = answer.body as { events?: unknown; nextCursor?: unknown };
  return {
    kind: "page",
    events: listedEvents(body.events),
    next: typeof body.nextCursor === "string" && body.nextCursor !== "" ? body.nextCursor : null,
  };
}

/** A page behind the ones already shown, without an event that is in the list already. */
export function appendEvents(
  shown: readonly ListedEvent[],
  page: readonly ListedEvent[],
): readonly ListedEvent[] {
  const seen = new Set(shown.map(({ id }) => id));
  return [...shown, ...page.filter(({ id }) => !seen.has(id))];
}
