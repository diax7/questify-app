import type { MessageKey } from "@questify/shared";
import { fullNameOf } from "#src/event/full-name.ts";
import type { Bilingual } from "#src/i18n/text.ts";

/** The desk polls an offer this often while it waits for the player's accept (desk_offer). */
export const OFFER_POLL_MS = 2000;

export type DeskState = "open" | "closed" | "finished";
export type HandoverConfirm = "collect_first" | "desk_offer";
export type DeskWindow = Readonly<{ opensAt: string; closesAt: string }>;

/** The prize desk as `GET /v1/operator/events/{id}/desk` (and the shop) answer it (FR-1716, ADR-150). */
export type DeskInfo = Readonly<{
  location: Bilingual | null;
  hours: readonly DeskWindow[] | null;
  state: DeskState;
  confirm: HandoverConfirm;
  /** The event's zone, to show the hours in. */
  timeZone: string;
  /** The desk sells from the shop (reservation Off and the shop on, FR-1834); false in the shop's own copy. */
  sells: boolean;
}>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const textOf = (value: unknown): Bilingual | null =>
  isRecord(value)
    ? {
        ar: typeof value["ar"] === "string" ? value["ar"] : null,
        en: typeof value["en"] === "string" ? value["en"] : null,
      }
    : null;

const STATES: readonly string[] = ["open", "closed", "finished"];

function windowsOf(value: unknown): DeskWindow[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  return value.flatMap((w: unknown): DeskWindow[] =>
    isRecord(w) && typeof w["opensAt"] === "string" && typeof w["closesAt"] === "string"
      ? [{ opensAt: w["opensAt"], closesAt: w["closesAt"] }]
      : [],
  );
}

/** Reads a desk; an unknown state reads as closed, so nothing is handed over on a guess. */
export function deskInfoOf(value: unknown): DeskInfo | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const state = typeof value["state"] === "string" ? value["state"] : "";
  return {
    location: textOf(value["location"]),
    hours: windowsOf(value["hours"]),
    state: STATES.includes(state) ? (state as DeskState) : "closed",
    confirm: value["confirm"] === "desk_offer" ? "desk_offer" : "collect_first",
    timeZone: typeof value["timeZone"] === "string" ? value["timeZone"] : "Asia/Riyadh",
    sells: value["reservation"] === false && value["shopOn"] !== false,
  };
}

/** The line under the desk's title. */
export function deskStateKey(desk: DeskInfo): MessageKey {
  if (desk.state === "open") {
    return desk.hours === null ? "operator.desk.alwaysOpen" : "operator.desk.open";
  }
  return desk.state === "closed" ? "operator.desk.closed" : "operator.desk.finished";
}

/** The organizer's photo of a prize: a link that is good for five minutes. */
export type PrizePhoto = Readonly<{ url: string; until: string }>;

export type DeskItem = Readonly<{
  id: string;
  kind: "item" | "experience";
  name: Bilingual;
  photo: PrizePhoto | null;
  /** When the pickup time runs out; null when the server sent none. */
  reservedUntil: string | null;
  /** The player tapped Collect and it is still live (collect_first). */
  ready: boolean;
  /** This desk's own offer is live (desk_offer). */
  offered: boolean;
  offerUntil: string | null;
  /** The winner's place for a rank prize (T-214); null for a shop item. */
  rank: number | null;
  /** A quest's reward (T-304d): labelled so at the desk. */
  questReward: boolean;
}>;

/** The player the desk found; `fullName` is set while the event shows full names to its staff (FR-1842). */
export type ScannedPlayer = Readonly<{ username: string; avatar: string; fullName: string | null }>;

/**
 * Why nothing can be handed over now (FR-1604, FR-1747, FR-1815): `paused` by the owner, or `held` (a flag or a ban;
 * the desk is never told which).
 */
export type DeskHold = "held" | "paused";

/** Whose prizes they are, and whether the desk may serve them now. */
export type Standing = Readonly<{
  player: ScannedPlayer;
  /** False for a player who left or was removed. */
  active: boolean;
  hold: DeskHold | null;
}>;

export type Found = Standing & Readonly<{ kind: "found"; items: readonly DeskItem[] }>;

export type Lookup = Found | Readonly<{ kind: "refused"; reason: MessageKey }>;

/** Why a scan at the desk found no one, in the station's own words where they are the same. */
const REFUSED: Readonly<Record<string, MessageKey>> = {
  invalid_code: "operator.red.invalidCode",
  old_code: "operator.red.oldCode",
  not_in_event: "operator.red.notInEvent",
  self_scan: "operator.red.selfScan",
  ability_off: "operator.desk.abilityOff",
};

const photoOf = (row: Record<string, unknown>): PrizePhoto | null => {
  const [url, until] = [row["photoUrl"], row["photoExpiresAt"]];
  return typeof url === "string" && typeof until === "string" ? { url, until } : null;
};

/** One prize as every answer of the desk writes it. */
export function itemOf(value: unknown): DeskItem | undefined {
  if (!isRecord(value) || typeof value["id"] !== "string") {
    return undefined;
  }
  return {
    id: value["id"],
    kind: value["kind"] === "experience" ? "experience" : "item",
    name: textOf(value["name"]) ?? { ar: null, en: null },
    photo: photoOf(value),
    reservedUntil: typeof value["reservedUntil"] === "string" ? value["reservedUntil"] : null,
    ready: value["ready"] === true,
    offered: value["offered"] === true,
    offerUntil: typeof value["offerUntil"] === "string" ? value["offerUntil"] : null,
    rank: typeof value["rank"] === "number" ? value["rank"] : null,
    questReward: value["source"] === "quest",
  };
}

/** Whose it is, as every answer of the desk writes it; undefined when it names nobody. */
export function standingOf(row: Record<string, unknown>): Standing | undefined {
  const player = row["player"];
  if (!isRecord(player)) return undefined;
  return {
    player: {
      username: String(player["username"]),
      avatar: String(player["avatar"]),
      fullName: fullNameOf(player["fullName"]),
    },
    active: row["active"] === true,
    hold: holdOf(row["hold"]),
  };
}

/** Reads `POST /v1/operator/desk/lookup`; undefined when the body is not one (a proxy page, a broken body). */
export function lookupOf(body: unknown): Lookup | undefined {
  if (!isRecord(body)) {
    return undefined;
  }
  if (body["result"] === "refused") {
    return { kind: "refused", reason: refusalOf(body) };
  }
  const standing = standingOf(body);
  if (body["result"] !== "found" || standing === undefined || !Array.isArray(body["items"])) {
    return undefined;
  }
  return { kind: "found", ...standing, items: body["items"].flatMap((row) => itemOf(row) ?? []) };
}

/** The words for a refused look-up; an unknown reason reads as an invalid code. */
export const refusalOf = (body: Record<string, unknown>): MessageKey =>
  REFUSED[String(body["reason"])] ?? "operator.red.invalidCode";

/** Anything but a known hold or none reads as held: nothing is handed over on a guess. */
export const holdOf = (hold: unknown): DeskHold | null =>
  hold === null || hold === undefined ? null : hold === "paused" ? "paused" : "held";

/** Reads `POST …/desk/find` (FR-1848): the same answer as a scan, or nobody by that name or number. */
export function findOf(body: unknown): Lookup | undefined {
  if (isRecord(body) && body["result"] === "none") {
    return { kind: "refused", reason: "crew.nobody" };
  }
  return lookupOf(body);
}

/** Whole minutes left of an item's pickup time, never below 0; null when unknown. */
export function pickupMinutesLeft(item: DeskItem, now: number): number | null {
  const until = item.reservedUntil === null ? Number.NaN : Date.parse(item.reservedUntil);
  return Number.isNaN(until) ? null : Math.max(0, Math.ceil((until - now) / 60_000));
}

/**
 * What a waiting item's row offers now. The server decides again on every tap; this only keeps the desk from offering
 * what it would refuse:
 * - `blocked`: the player left or was removed; `paused` and `held`: the owner must act first (Cancel stays);
 * - `closed`: outside the desk's hours (look-up still works);
 * - collect_first: `hand_over` once the player tapped Collect, else `not_ready`;
 * - desk_offer: `offer`, then `waiting` while this desk's offer is live.
 */
export type ItemAction =
  | "blocked"
  | "paused"
  | "held"
  | "closed"
  | "hand_over"
  | "not_ready"
  | "offer"
  | "waiting";

export function itemAction(
  item: DeskItem,
  desk: DeskInfo,
  found: Readonly<{ active: boolean; hold: DeskHold | null }>,
  now: number,
): ItemAction {
  if (!found.active) {
    return "blocked";
  }
  if (found.hold !== null) {
    return found.hold;
  }
  if (desk.state !== "open") {
    return "closed";
  }
  if (desk.confirm === "collect_first") {
    return item.ready ? "hand_over" : "not_ready";
  }
  return offerLive(item.offered, item.offerUntil, now) ? "waiting" : "offer";
}

/** Whether an offer is live: made, and its time not yet up. */
export const offerLive = (offered: boolean, offerUntil: string | null, now: number): boolean =>
  offered && offerUntil !== null && Date.parse(offerUntil) > now;

/** The button's words, before anything was handed over: an experience is confirmed, an item handed over (FR-509). */
export const actionLabel = ({ kind }: DeskItem): MessageKey =>
  kind === "experience" ? "operator.confirm" : "operator.desk.handOver";

/** What the server says about one reservation when the desk asks after it. */
export type OfferPoll = Readonly<{ status: string; offered: boolean; offerUntil: string | null }>;

/** Where an offer stands after a poll: the player accepted, the desk keeps waiting, or it lapsed or ended. */
export type OfferOutcome = "accepted" | "waiting" | "lapsed" | "ended";

export function offerOutcome(poll: OfferPoll, now: number): OfferOutcome {
  if (poll.status === "handed_over") {
    return "accepted";
  }
  if (poll.status !== "reserved") {
    return "ended";
  }
  return offerLive(poll.offered, poll.offerUntil, now) ? "waiting" : "lapsed";
}

/** Whether the scanned player can buy a reward now (FR-1834); the desk never sees their balance. */
export type SaleCan = "ok" | "too_few_points" | "limit" | "sold_out" | "not_open";

export type SaleReward = Readonly<{
  id: string;
  kind: "item" | "experience";
  name: Bilingual;
  price: number;
  can: SaleCan;
}>;

const CANS: readonly string[] = ["ok", "too_few_points", "limit", "sold_out", "not_open"];

/** Why a reward cannot be offered now, in words; `ok` has the Offer button instead. */
export const CAN_TEXT: Readonly<Record<Exclude<SaleCan, "ok">, MessageKey>> = {
  too_few_points: "operator.desk.can.tooFewPoints",
  limit: "operator.desk.can.limit",
  sold_out: "operator.desk.can.soldOut",
  not_open: "operator.desk.can.notOpen",
};

export type SaleList =
  | Readonly<{ kind: "rewards"; rewards: readonly SaleReward[] }>
  | Readonly<{ kind: "refused"; reason: MessageKey }>;

/** Reads `POST /v1/operator/desk/sale-rewards`; undefined when the body is not one. An unknown `can` reads as not open. */
export function saleRewardsOf(body: unknown): SaleList | undefined {
  if (!isRecord(body)) {
    return undefined;
  }
  if (body["result"] === "refused") {
    return { kind: "refused", reason: refusalOf(body) };
  }
  if (body["result"] !== "found" || !Array.isArray(body["rewards"])) {
    return undefined;
  }
  const rewards = body["rewards"].flatMap((row: unknown): SaleReward[] => {
    if (!isRecord(row) || typeof row["id"] !== "string" || typeof row["price"] !== "number") {
      return [];
    }
    const can =
      typeof row["can"] === "string" && CANS.includes(row["can"]) ? row["can"] : "not_open";
    return [
      {
        id: row["id"],
        kind: row["kind"] === "experience" ? "experience" : "item",
        name: textOf(row["name"]) ?? { ar: null, en: null },
        price: row["price"],
        can: can as SaleCan,
      },
    ];
  });
  return { kind: "rewards", rewards };
}

/** Where a sale stands after the desk's poll. */
export type SaleOutcome = "paid" | "waiting" | "refused" | "declined" | "withdrawn" | "lapsed";

export function saleOutcome(poll: Readonly<{ status: string }>): SaleOutcome {
  switch (poll.status) {
    case "accepted":
      return "paid";
    case "offered":
      return "waiting";
    case "refused":
    case "declined":
    case "withdrawn":
      return poll.status;
    default:
      return "lapsed";
  }
}

/** The words for a sale that ended; `refused` names the reason when it is one the desk knows. */
export function saleEndKey(
  outcome: Exclude<SaleOutcome, "waiting">,
  reason: string | null,
): MessageKey {
  switch (outcome) {
    case "paid":
      return "operator.desk.salePaid";
    case "declined":
      return "operator.desk.saleDeclined";
    case "withdrawn":
      return "operator.desk.saleWithdrawn";
    case "lapsed":
      return "operator.desk.saleLapsed";
    case "refused":
      return REFUSAL_TEXT[reason ?? ""] ?? "operator.desk.saleNotPaid";
  }
}

/** A Pay's refusal the desk can name (the error code the player saw). */
const REFUSAL_TEXT: Readonly<Record<string, MessageKey>> = {
  sold_out: "operator.desk.can.soldOut",
  not_enough_balance: "operator.desk.can.tooFewPoints",
  reward_limit_reached: "operator.desk.can.limit",
  held: "operator.desk.held",
  paused: "operator.desk.paused",
};
