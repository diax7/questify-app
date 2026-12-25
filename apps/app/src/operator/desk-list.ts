import type { Session } from "#src/api/session.ts";
import { removedOr, type Common, type Removed } from "#src/operator/answers.ts";
import { itemOf, standingOf, type DeskItem, type Standing } from "#src/operator/desk.ts";

/** One prize that waits at the desk, since when, and whose it is: what a scan of that player would show of it. */
export type WaitingPrize = DeskItem & Standing & Readonly<{ reservedAt: string }>;

export type DeskList = Readonly<{ prizes: readonly WaitingPrize[]; more: boolean }>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

function prizeOf(row: unknown): WaitingPrize[] {
  if (!isRecord(row)) return [];
  const [item, standing] = [itemOf(row), standingOf(row)];
  if (item === undefined || standing === undefined) return [];
  return [{ ...item, ...standing, reservedAt: String(row["reservedAt"]) }];
}

/** Whoever has tapped Collect stands at the desk now; behind them the oldest reservation first, as the server sends them. */
export const readyFirst = (prizes: readonly WaitingPrize[]): readonly WaitingPrize[] => [
  ...prizes.filter(({ ready }) => ready),
  ...prizes.filter(({ ready }) => !ready),
];

/** Each read brings new links to the same photos: one that is still good stays on the page, so nothing flickers. */
export function withSamePhotos(
  prizes: readonly WaitingPrize[],
  before: readonly WaitingPrize[],
  now: number,
): readonly WaitingPrize[] {
  const shown = new Map(before.map(({ id, photo }) => [id, photo]));
  return prizes.map((prize) => {
    const photo = shown.get(prize.id) ?? null;
    const good = prize.photo !== null && photo !== null && Date.parse(photo.until) > now;
    return good ? { ...prize, photo } : prize;
  });
}

/** Everything that waits at the event's desk, page after page, as far as it was asked for. */
export async function fetchDeskList(
  session: Pick<Session, "request">,
  eventId: string,
  pages: number,
): Promise<Readonly<{ kind: "list"; list: DeskList }> | Removed | Common> {
  const path = `/v1/operator/events/${encodeURIComponent(eventId)}/desk/waiting`;
  const prizes: WaitingPrize[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < pages; page += 1) {
    const answer = await session.request({
      method: "GET",
      path: cursor === null ? path : `${path}?cursor=${encodeURIComponent(cursor)}`,
    });
    if (answer.kind !== "ok") return removedOr(answer);
    // An answer without its list was cut off on its way: it does not say that nothing waits.
    if (!isRecord(answer.body) || !Array.isArray(answer.body["items"])) return { kind: "network" };
    prizes.push(...answer.body["items"].flatMap(prizeOf));
    const next = answer.body["nextCursor"];
    cursor = typeof next === "string" ? next : null;
    if (cursor === null) break;
  }
  return { kind: "list", list: { prizes, more: cursor !== null } };
}
