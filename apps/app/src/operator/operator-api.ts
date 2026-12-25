import type { AuthedResult, Session } from "#src/api/session.ts";
import { clockOffset } from "#src/event/games.ts";
import type { Bilingual } from "#src/i18n/text.ts";
import {
  common,
  removedOr,
  type Common,
  type Refused,
  type Removed,
} from "#src/operator/answers.ts";
import {
  awardFormOf,
  foundPlayerOf,
  type AwardForm,
  type FoundPlayer,
} from "#src/operator/award.ts";
import {
  deskInfoOf,
  findOf,
  lookupOf,
  saleRewardsOf,
  type DeskInfo,
  type Lookup,
  type SaleList,
} from "#src/operator/desk.ts";
import { SCAN_LIMIT_MS } from "#src/operator/station-flow.ts";
import { stationResult, type Hours, type StationResult } from "#src/operator/station.ts";

type Requester = Pick<Session, "request">;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

export const isText = (value: unknown): value is Bilingual =>
  isRecord(value) &&
  (value["ar"] === null || typeof value["ar"] === "string") &&
  (value["en"] === null || typeof value["en"] === "string");

const strings = (value: unknown): readonly string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

/** The rows of a list. An answer that holds none was cut off on its way: it does not say that the list is empty. */
const rowsOf = (body: unknown, name: string): readonly unknown[] | undefined =>
  isRecord(body) && Array.isArray(body[name]) ? body[name] : undefined;

export type InvitePreview = Readonly<{
  event: Readonly<{ id: string; name: Bilingual }>;
  abilities: readonly string[];
}>;

/** FR-903: what the confirm screen shows; nothing is written. */
export async function previewInvite(
  session: Requester,
  token: string,
): Promise<Readonly<{ kind: "preview"; preview: InvitePreview }> | Common> {
  const answer = await session.request({
    method: "POST",
    path: "/v1/operator-invites/preview",
    body: { token },
  });
  if (answer.kind !== "ok") {
    return common(answer);
  }
  const body = answer.body;
  const event = isRecord(body) ? body["event"] : undefined;
  if (!isRecord(event) || typeof event["id"] !== "string" || !isText(event["name"])) {
    return { kind: "network" };
  }
  return {
    kind: "preview",
    preview: {
      event: { id: event["id"], name: event["name"] },
      abilities: strings(isRecord(body) ? body["abilities"] : undefined),
    },
  };
}

export async function claimInvite(
  session: Requester,
  token: string,
  idempotencyKey: string,
): Promise<Readonly<{ kind: "claimed"; eventId: string }> | Common> {
  const answer = await session.request({
    method: "POST",
    path: "/v1/operator-invites/claim",
    body: { token },
    headers: { "idempotency-key": idempotencyKey },
  });
  if (answer.kind !== "ok") {
    return common(answer);
  }
  const eventId = isRecord(answer.body) ? answer.body["eventId"] : undefined;
  return typeof eventId === "string" ? { kind: "claimed", eventId } : { kind: "network" };
}

/** An event the person staffs (`GET /v1/me/operator-events`). */
export type OperatorEvent = Readonly<{
  eventId: string;
  name: Bilingual;
  statusNow: string;
  /** The event's zone, for the desk's hours. */
  timezone: string;
  abilities: readonly string[];
  canPlay: boolean;
  /** The quests the owner keeps this operator to; empty for all of them, and only then for the sessions' doors too. */
  questIds: readonly string[];
  enrollmentStatus: string | null;
}>;

/** One of them, or nothing for a row this app cannot read. */
export function operatorEventOf(row: unknown): OperatorEvent | undefined {
  if (!isRecord(row) || typeof row["eventId"] !== "string" || !isText(row["name"])) {
    return undefined;
  }
  return {
    eventId: row["eventId"],
    name: row["name"],
    statusNow: String(row["statusNow"]),
    timezone: typeof row["timezone"] === "string" ? row["timezone"] : "Asia/Riyadh",
    abilities: strings(row["abilities"]),
    canPlay: row["canPlay"] === true,
    questIds: strings(row["questIds"]),
    enrollmentStatus: typeof row["enrollmentStatus"] === "string" ? row["enrollmentStatus"] : null,
  };
}

export async function fetchOperatorEvents(
  session: Requester,
): Promise<Readonly<{ kind: "events"; events: readonly OperatorEvent[] }> | Common> {
  const answer = await session.request({ method: "GET", path: "/v1/me/operator-events" });
  if (answer.kind !== "ok") {
    return common(answer);
  }
  const rows = rowsOf(answer.body, "events");
  if (rows === undefined) return { kind: "network" };
  return { kind: "events", events: rows.flatMap((row) => operatorEventOf(row) ?? []) };
}

/** A station the operator may pick (FR-921), between which moments it counts, and their counts at it. */
export type Station = Hours &
  Readonly<{
    questId: string;
    title: Bilingual;
    points: number;
    doneToday: number;
    doneTotal: number;
    /** A challenge is a task the operator confirms (ADR-197); a scan quest is the other kind. */
    challenge: boolean;
  }>;

/**
 * What an operator may stand at, and how far the server's clock is ahead of this phone's: a scan is judged by the server's,
 * so a phone that is set wrong does not call a shut station open.
 */
export type StationList = Readonly<{ stations: readonly Station[]; aheadMs: number }>;

/** A moment the server names; one this app cannot read is none. */
const momentOf = (value: unknown): string | null =>
  typeof value === "string" && !Number.isNaN(Date.parse(value)) ? value : null;

export async function fetchStations(
  session: Requester,
  eventId: string,
): Promise<(Readonly<{ kind: "stations" }> & StationList) | Common> {
  const answer = await session.request({
    method: "GET",
    path: `/v1/operator/events/${encodeURIComponent(eventId)}/stations`,
  });
  if (answer.kind !== "ok") {
    return common(answer);
  }
  const rows = rowsOf(answer.body, "stations");
  if (rows === undefined) return { kind: "network" };
  // Where the organizer has hidden or deleted the quest nobody can stand: the server turns away every scan there.
  const open = rows.filter((row) => !isRecord(row) || row["visible"] !== false);
  const stations = open.flatMap((row): Station[] =>
    isRecord(row) && typeof row["questId"] === "string" && isText(row["title"])
      ? [
          {
            questId: row["questId"],
            title: row["title"],
            points: Number(row["points"]),
            doneToday: Number(row["doneToday"]),
            doneTotal: Number(row["doneTotal"]),
            challenge: row["type"] === "challenge",
            opensAt: momentOf(row["opensAt"]),
            closesAt: momentOf(row["closesAt"]),
          },
        ]
      : [],
  );
  const serverNow = isRecord(answer.body) ? momentOf(answer.body["serverNow"]) : null;
  const aheadMs = serverNow === null ? 0 : clockOffset(serverNow, Date.now());
  return { kind: "stations", stations, aheadMs };
}

export type ScanRequest = Readonly<{ questId: string; code: string; idempotencyKey: string }>;

/**
 * A station scan's answer. `practice` is what the server said (`practice: true` on the practice route), never the
 * phone's switch, so the "Practice · not saved" line can only show for a scan that was in fact not saved.
 */
export type ScanAnswer =
  | Readonly<{ kind: "result"; result: StationResult; practice: boolean }>
  | Readonly<{ kind: "removed" }>
  | Common;

async function postScan(
  session: Requester,
  path: string,
  request: ScanRequest,
  headers?: Readonly<Record<string, string>>,
): Promise<ScanAnswer> {
  const answer = await session.request({
    method: "POST",
    path,
    body: { questId: request.questId, code: request.code },
    timeoutMs: SCAN_LIMIT_MS,
    ...(headers === undefined ? {} : { headers }),
  });
  if (answer.kind !== "ok") {
    return removedOr(answer);
  }
  const result = stationResult(answer.body);
  const practice = isRecord(answer.body) && answer.body["practice"] === true;
  return result === undefined ? { kind: "network" } : { kind: "result", result, practice };
}

/** FR-923, FR-924: one scan at the station; `removed` means the owner removed this operator (FR-905). */
export function scanPlayer(session: Requester, request: ScanRequest): Promise<ScanAnswer> {
  return postScan(session, "/v1/operator/scan", request, {
    "idempotency-key": request.idempotencyKey,
  });
}

/** FR-929: a practice scan shows the real result and saves nothing; it takes no Idempotency-Key. */
export function practiceScanPlayer(session: Requester, request: ScanRequest): Promise<ScanAnswer> {
  return postScan(session, "/v1/operator/scan/practice", request);
}

/** The one place the station picks its door: practice mode on, the practice route; off, the real one (ADR-249). */
export function scanFor(
  practice: boolean,
): (session: Requester, request: ScanRequest) => Promise<ScanAnswer> {
  return practice ? practiceScanPlayer : scanPlayer;
}

/** My station today (FR-928): the picked station's completions today and in the last hour, by everyone. */
export type StationToday = Readonly<{ today: number; lastHour: number }>;

export async function fetchStationToday(
  session: Requester,
  eventId: string,
  questId: string,
): Promise<
  Readonly<{ kind: "counts"; counts: StationToday }> | Readonly<{ kind: "removed" }> | Common
> {
  const answer = await session.request({
    method: "GET",
    path: `/v1/operator/events/${encodeURIComponent(eventId)}/stations/${encodeURIComponent(questId)}/today`,
  });
  if (answer.kind !== "ok") {
    return removedOr(answer);
  }
  const body = isRecord(answer.body) ? answer.body : {};
  const today = body["today"];
  const lastHour = body["lastHour"];
  return typeof today === "number" && typeof lastHour === "number"
    ? { kind: "counts", counts: { today, lastHour } }
    : { kind: "network" };
}

/** FR-907: an operator the owner allows to play joins as a player, with the join card in force. */
export async function playAsPlayer(
  session: Requester,
  eventId: string,
  cardVersion: string,
  idempotencyKey: string,
): Promise<Readonly<{ kind: "joined" }> | Common> {
  const answer = await session.request({
    method: "POST",
    path: `/v1/events/${encodeURIComponent(eventId)}/operator/play`,
    body: { cardVersion },
    headers: { "idempotency-key": idempotencyKey },
  });
  return answer.kind === "ok" ? { kind: "joined" } : common(answer);
}

/** The player's fixed My QR (ADR-137). */
export async function fetchMyQr(
  session: Requester,
): Promise<Readonly<{ kind: "code"; token: string }> | Common> {
  const answer = await session.request({ method: "GET", path: "/v1/me/qr" });
  if (answer.kind !== "ok") {
    return common(answer);
  }
  const token = isRecord(answer.body) ? answer.body["token"] : undefined;
  return typeof token === "string" ? { kind: "code", token } : { kind: "network" };
}

export async function resetMyQr(
  session: Requester,
  idempotencyKey: string,
): Promise<Readonly<{ kind: "code"; token: string }> | Common> {
  const answer = await session.request({
    method: "POST",
    path: "/v1/me/qr/reset",
    headers: { "idempotency-key": idempotencyKey },
  });
  if (answer.kind !== "ok") {
    return common(answer);
  }
  const token = isRecord(answer.body) ? answer.body["token"] : undefined;
  return typeof token === "string" ? { kind: "code", token } : { kind: "network" };
}

/** The desk's header before any scan (FR-1716). */
export async function fetchDesk(
  session: Requester,
  eventId: string,
): Promise<Readonly<{ kind: "desk"; desk: DeskInfo }> | Removed | Common> {
  const answer = await session.request({
    method: "GET",
    path: `/v1/operator/events/${encodeURIComponent(eventId)}/desk`,
  });
  if (answer.kind !== "ok") {
    return removedOr(answer);
  }
  const desk = deskInfoOf(isRecord(answer.body) ? answer.body["desk"] : undefined);
  return desk === undefined ? { kind: "network" } : { kind: "desk", desk };
}

/** FR-925: who the desk scanned and what waits for them; nothing is written (FR-926). */
export async function lookUpAtDesk(
  session: Requester,
  eventId: string,
  code: string,
): Promise<Readonly<{ kind: "lookup"; lookup: Lookup }> | Removed | Common> {
  const answer = await session.request({
    method: "POST",
    path: "/v1/operator/desk/lookup",
    body: { eventId, code },
    timeoutMs: SCAN_LIMIT_MS,
  });
  if (answer.kind !== "ok") {
    return removedOr(answer);
  }
  const lookup = lookupOf(answer.body);
  return lookup === undefined ? { kind: "network" } : { kind: "lookup", lookup };
}

/**
 * FR-1848: the desk finds a member by exact username or mobile number when My QR will not scan; the answer reads
 * like a scan's. Too many finds is a refusal with the server's words.
 */
export async function findAtDesk(
  session: Requester,
  eventId: string,
  query: string,
): Promise<Readonly<{ kind: "lookup"; lookup: Lookup }> | AwardRefused | Removed | Common> {
  const answer = await session.request({
    method: "POST",
    path: `/v1/operator/events/${encodeURIComponent(eventId)}/desk/find`,
    body: { query },
    timeoutMs: SCAN_LIMIT_MS,
  });
  if (answer.kind !== "ok") {
    return awardRefusedOr(answer);
  }
  const lookup = findOf(answer.body);
  return lookup === undefined ? { kind: "network" } : { kind: "lookup", lookup };
}

/** Handed over (collect first: final) or Hand over (desk offer: the player accepts) (FR-507, FR-509). */
export async function handOverAtDesk(
  session: Requester,
  redemptionId: string,
  idempotencyKey: string,
): Promise<
  | Readonly<{ kind: "handed_over" }>
  | Readonly<{ kind: "offered"; offerUntil: string | null }>
  | Removed
  | Common
> {
  const answer = await session.request({
    method: "POST",
    path: `/v1/operator/redemptions/${encodeURIComponent(redemptionId)}/hand-over`,
    headers: { "idempotency-key": idempotencyKey },
  });
  if (answer.kind !== "ok") {
    return removedOr(answer);
  }
  const body = isRecord(answer.body) ? answer.body : {};
  if (body["status"] === "handed_over") {
    return { kind: "handed_over" };
  }
  return body["status"] === "offered"
    ? {
        kind: "offered",
        offerUntil: typeof body["offerUntil"] === "string" ? body["offerUntil"] : null,
      }
    : { kind: "network" };
}

/** The desk's poll while it waits for the player's accept. */
export async function pollOffer(
  session: Requester,
  redemptionId: string,
): Promise<
  | Readonly<{ kind: "poll"; status: string; offered: boolean; offerUntil: string | null }>
  | Removed
  | Common
> {
  const answer = await session.request({
    method: "GET",
    path: `/v1/operator/redemptions/${encodeURIComponent(redemptionId)}`,
  });
  if (answer.kind !== "ok") {
    return removedOr(answer);
  }
  const body = isRecord(answer.body) ? answer.body : {};
  return {
    kind: "poll",
    status: String(body["status"]),
    offered: body["offered"] === true,
    offerUntil: typeof body["offerUntil"] === "string" ? body["offerUntil"] : null,
  };
}

/** The operator's Cancel (FR-513, FR-1603): the player's points and the unit come back. */
export async function cancelAtDesk(
  session: Requester,
  redemptionId: string,
  idempotencyKey: string,
): Promise<Readonly<{ kind: "cancelled" }> | Removed | Common> {
  const answer = await session.request({
    method: "POST",
    path: `/v1/operator/redemptions/${encodeURIComponent(redemptionId)}/cancel`,
    headers: { "idempotency-key": idempotencyKey },
  });
  return answer.kind === "ok" ? { kind: "cancelled" } : removedOr(answer);
}

/** "Redeem from the shop" (FR-1834): the scanned player's offerable rewards, from the same My QR the lookup read. */
export async function fetchSaleRewards(
  session: Requester,
  eventId: string,
  code: string,
): Promise<Readonly<{ kind: "list"; list: SaleList }> | Removed | Common> {
  const answer = await session.request({
    method: "POST",
    path: "/v1/operator/desk/sale-rewards",
    body: { eventId, code },
  });
  if (answer.kind !== "ok") {
    return removedOr(answer);
  }
  const list = saleRewardsOf(answer.body);
  return list === undefined ? { kind: "network" } : { kind: "list", list };
}

/** The desk offers one reward for 2 minutes; nothing is paid until the player's Pay. The key is the tap's. */
export async function offerSaleAtDesk(
  session: Requester,
  request: Readonly<{ eventId: string; code: string; rewardId: string }>,
  idempotencyKey: string,
): Promise<
  | Readonly<{ kind: "offered"; saleId: string; justBought: boolean }>
  | Readonly<{ kind: "list"; list: SaleList }>
  | Removed
  | Common
> {
  const answer = await session.request({
    method: "POST",
    path: "/v1/operator/desk/sales",
    body: request,
    headers: { "idempotency-key": idempotencyKey },
  });
  if (answer.kind !== "ok") {
    return removedOr(answer);
  }
  const body = isRecord(answer.body) ? answer.body : {};
  const sale = isRecord(body["sale"]) ? body["sale"] : {};
  if (body["result"] === "offered" && typeof sale["id"] === "string") {
    return { kind: "offered", saleId: sale["id"], justBought: sale["justBought"] === true };
  }
  const list = saleRewardsOf(body);
  return list === undefined ? { kind: "network" } : { kind: "list", list };
}

/** The desk's poll while it waits for the player's Pay. */
export async function pollSale(
  session: Requester,
  saleId: string,
): Promise<Readonly<{ kind: "poll"; status: string; reason: string | null }> | Removed | Common> {
  const answer = await session.request({
    method: "GET",
    path: `/v1/operator/desk/sales/${encodeURIComponent(saleId)}`,
  });
  if (answer.kind !== "ok") {
    return removedOr(answer);
  }
  const body = isRecord(answer.body) ? answer.body : {};
  return {
    kind: "poll",
    status: String(body["status"]),
    reason: typeof body["reason"] === "string" ? body["reason"] : null,
  };
}

/** The desk takes its offer back. One that had `ended` stays as it ended: the player may have paid just before. */
export async function withdrawSaleAtDesk(
  session: Requester,
  saleId: string,
): Promise<Readonly<{ kind: "withdrawn" | "ended" }> | Removed | Common> {
  const answer = await session.request({
    method: "POST",
    path: `/v1/operator/desk/sales/${encodeURIComponent(saleId)}/withdraw`,
  });
  if (answer.kind !== "ok") return removedOr(answer);
  const withdrawn = isRecord(answer.body) ? answer.body["withdrawn"] : undefined;
  if (typeof withdrawn !== "boolean") return { kind: "network" };
  return { kind: withdrawn ? "withdrawn" : "ended" };
}

/** A refused award or find keeps the API's details: an over-cap refusal names the cap and what is left (FR-310). */
export type AwardRefused = Refused & Readonly<{ details: Readonly<Record<string, unknown>> }>;

const awardRefusedOr = (answer: AuthedResult): AwardRefused | Removed | Common => {
  const other = removedOr(answer);
  return other.kind === "refused" && answer.kind === "error"
    ? { ...other, details: answer.details }
    : other;
};

/** The award form (FR-310): the caps, what is left today, the quests this operator may award. */
export async function fetchAwardForm(
  session: Requester,
  eventId: string,
): Promise<Readonly<{ kind: "form"; form: AwardForm }> | AwardRefused | Removed | Common> {
  const answer = await session.request({
    method: "GET",
    path: `/v1/operator/events/${encodeURIComponent(eventId)}/award`,
  });
  if (answer.kind !== "ok") {
    return awardRefusedOr(answer);
  }
  const form = awardFormOf(answer.body);
  return form === undefined ? { kind: "network" } : { kind: "form", form };
}

/** FR-308: one member of the event by exact username or mobile number; `null` when there is no match. */
export async function findPlayerToAward(
  session: Requester,
  eventId: string,
  query: string,
): Promise<
  Readonly<{ kind: "found"; player: FoundPlayer | null }> | AwardRefused | Removed | Common
> {
  const answer = await session.request({
    method: "POST",
    path: `/v1/operator/events/${encodeURIComponent(eventId)}/find-player`,
    body: { query },
    timeoutMs: SCAN_LIMIT_MS,
  });
  if (answer.kind !== "ok") {
    return awardRefusedOr(answer);
  }
  const player = foundPlayerOf(answer.body);
  return player === undefined ? { kind: "network" } : { kind: "found", player };
}

/** FR-308 to FR-310: the award itself; a retry of the same confirm reuses its key and is answered once. */
export async function sendAward(
  session: Requester,
  body: Readonly<Record<string, string | number>>,
  idempotencyKey: string,
): Promise<Readonly<{ kind: "awarded"; points: number }> | AwardRefused | Removed | Common> {
  const answer = await session.request({
    method: "POST",
    path: "/v1/operator/award",
    body,
    headers: { "idempotency-key": idempotencyKey },
  });
  if (answer.kind !== "ok") {
    return awardRefusedOr(answer);
  }
  const points = isRecord(answer.body) ? answer.body["points"] : undefined;
  return typeof points === "number" ? { kind: "awarded", points } : { kind: "network" };
}
