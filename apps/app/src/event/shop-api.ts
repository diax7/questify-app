import { readEventTerms, type EventTerms, type LocalizedText } from "@questify/shared";
import type { AuthedResult, Session } from "#src/api/session.ts";
import { undecided } from "#src/api/undecided.ts";
import { clockOffset } from "#src/event/games.ts";
import type { Bilingual } from "#src/i18n/text.ts";
import { lockNoteOf, type CommunityLock } from "#src/event/unlock.ts";
import { deskInfoOf, type DeskInfo } from "#src/operator/desk.ts";

/** A reward as `GET /v1/events/{id}/shop` gives it (T-201). A newer server's unknown kind or section shows as is. */
export type ShopReward = Readonly<{
  id: string;
  kind: string;
  name: Bilingual;
  description: Bilingual;
  price: number;
  stockLeft: number;
  perPlayerLimit: number | null;
  heldByMe: number;
  opensAt: string | null;
  closesAt: string | null;
  section: string | null;
  tags: Readonly<{ new: boolean; limited: boolean; popular: boolean }>;
  /** The community goal still locking it (T-306c); null when open or from an older API. */
  communityLock: CommunityLock | null;
  /** The picture the organizer gave it (C-03): an image id for the event's image door, or null for one of ours. */
  image: string | null;
}>;

export type MyRedemption = Readonly<{
  rewardId?: string;
  id: string;
  kind: string;
  name: Bilingual;
  price: number;
  status: string;
  reservedUntil: string | null;
  /** The player's live Collect (collect first), or null. */
  collectUntil: string | null;
  /** When it was handed over, given back or ran out; null while it waits, and from an older API. */
  endedAt: string | null;
  /** A delivered digital reward's code (FR-511); null for anything else, or when the server could not open it. */
  code: string | null;
  codeUnavailable: boolean;
  /** A rehearsal's test code (T-211): never a real one. */
  testCode: boolean;
  /** The winner's place for a rank prize (T-214): no price, no Cancel; null for a shop item. */
  rank: number | null;
  /** Where it comes from (T-304d): the shop, a rank prize or a quest; only a shop item is the player's to cancel. */
  source: RedemptionSource;
  /** The picture of its reward, also when that has left the shop since. */
  image: string | null;
}>;

export type RedemptionSource = "shop" | "rank" | "quest";

/** A redemption's source as sent; an older API sends none: a rank prize then has its place. */
export function sourceOf(value: unknown, rank: number | null): RedemptionSource {
  if (value === "shop" || value === "rank" || value === "quest") {
    return value;
  }
  return rank === null ? "shop" : "rank";
}

export type ShopView = Readonly<{
  shop: Readonly<{
    state: string;
    /** When the shop closes (the event's end and its days after); null without an end, and from an older API. */
    closesAt: string | null;
    pickupMinutes: number;
    rules: Bilingual | null;
    firstRedemption: boolean;
    /** A purchase now also lowers the ranking (FR-1847). */
    spendLowersRank: boolean;
    /** Prize reservation (FR-1834): false means items and experiences are redeemed at the desk, not reserved. */
    reservation: boolean;
    /** The prize desk, shown on every reservation (FR-1716). */
    desk: DeskInfo;
  }>;
  balance: number;
  /** The reward pinned as the player's goal (FR-517, T-213), or null. */
  goalRewardId: string | null;
  rewards: readonly ShopReward[];
  redemptions: readonly MyRedemption[];
}>;

export type ShopAnswer =
  | Readonly<{ kind: "shop"; view: ShopView }>
  | Readonly<{ kind: "gone" }>
  /** No shop came. `refused` is the server's no, as for a shop that is switched off: asking again brings nothing. */
  | Readonly<{ kind: "network"; refused?: true }>
  | Readonly<{ kind: "signed_out" }>;

/** Whether nobody answered, so asking again may bring more. */
export const noAnswer = (answer: ShopAnswer): boolean =>
  answer.kind === "network" && answer.refused !== true;

/**
 * What the shop shows after a new answer. A lost connection never takes a shop away that is already there; the server's no
 * does, for nothing on it is true any more. What the player still holds waits on Home (ADR-384).
 */
export const keepShop = (now: ShopAnswer | undefined, next: ShopAnswer): ShopAnswer =>
  noAnswer(next) && now?.kind === "shop" ? now : next;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const textOf = (value: unknown): Bilingual =>
  isRecord(value)
    ? {
        ar: typeof value["ar"] === "string" ? value["ar"] : null,
        en: typeof value["en"] === "string" ? value["en"] : null,
      }
    : { ar: null, en: null };

const numberOf = (value: unknown, fallback = 0): number =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

const stringOr = (value: unknown): string | null => (typeof value === "string" ? value : null);

function rewardOf(value: unknown): ShopReward | undefined {
  if (!isRecord(value) || typeof value["id"] !== "string") {
    return undefined;
  }
  const tags = isRecord(value["tags"]) ? value["tags"] : {};
  return {
    id: value["id"],
    kind: typeof value["kind"] === "string" ? value["kind"] : "item",
    name: textOf(value["name"]),
    description: textOf(value["description"]),
    price: numberOf(value["price"]),
    stockLeft: numberOf(value["stockLeft"]),
    perPlayerLimit: typeof value["perPlayerLimit"] === "number" ? value["perPlayerLimit"] : null,
    heldByMe: numberOf(value["heldByMe"]),
    opensAt: stringOr(value["opensAt"]),
    closesAt: stringOr(value["closesAt"]),
    section: stringOr(value["section"]),
    tags: {
      new: tags["new"] === true,
      limited: tags["limited"] === true,
      popular: tags["popular"] === true,
    },
    communityLock: lockNoteOf(value["communityLock"]),
    image: stringOr(value["image"]),
  };
}

function redemptionOf(value: unknown): MyRedemption | undefined {
  if (!isRecord(value) || typeof value["id"] !== "string" || typeof value["status"] !== "string") {
    return undefined;
  }
  return {
    ...(typeof value["rewardId"] === "string" ? { rewardId: value["rewardId"] } : {}),
    id: value["id"],
    kind: typeof value["kind"] === "string" ? value["kind"] : "item",
    name: textOf(value["name"]),
    price: numberOf(value["price"]),
    status: value["status"],
    reservedUntil: stringOr(value["reservedUntil"]),
    collectUntil: stringOr(value["collectUntil"]),
    endedAt: stringOr(value["endedAt"]),
    code: stringOr(value["code"]),
    codeUnavailable: value["codeUnavailable"] === true,
    testCode: value["testCode"] === true,
    rank: typeof value["rank"] === "number" ? value["rank"] : null,
    source: sourceOf(value["source"], typeof value["rank"] === "number" ? value["rank"] : null),
    image: stringOr(value["image"]),
  };
}

/** Reads the shop answer; undefined when it is not one (a proxy page, a broken body). Bad rows are left out. */
export function readShop(body: unknown): ShopView | undefined {
  if (!isRecord(body) || !isRecord(body["shop"]) || !Array.isArray(body["rewards"])) {
    return undefined;
  }
  const shop = body["shop"];
  const rules = shop["rules"] === null ? null : textOf(shop["rules"]);
  return {
    shop: {
      state: typeof shop["state"] === "string" ? shop["state"] : "closed",
      closesAt: stringOr(shop["closesAt"]),
      pickupMinutes: numberOf(shop["pickupMinutes"], 120),
      rules,
      firstRedemption: shop["firstRedemption"] === true,
      spendLowersRank: shop["spendLowersRank"] === true,
      reservation: shop["reservation"] !== false,
      desk: deskInfoOf(shop["desk"]) ?? {
        location: null,
        hours: null,
        state: "closed",
        confirm: "collect_first",
        timeZone: "Asia/Riyadh",
        sells: false,
      },
    },
    balance: numberOf(body["balance"]),
    goalRewardId: stringOr(body["goalRewardId"]),
    rewards: body["rewards"].map(rewardOf).filter((r): r is ShopReward => r !== undefined),
    redemptions: (Array.isArray(body["redemptions"]) ? body["redemptions"] : [])
      .map(redemptionOf)
      .filter((r): r is MyRedemption => r !== undefined),
  };
}

export async function fetchShop(
  session: Pick<Session, "request">,
  eventId: string,
): Promise<ShopAnswer> {
  const answer = await session.request({
    method: "GET",
    path: `/v1/events/${encodeURIComponent(eventId)}/shop`,
  });
  if (answer.kind === "ok") {
    const view = readShop(answer.body);
    return view === undefined ? { kind: "network" } : { kind: "shop", view };
  }
  if (answer.kind !== "error") {
    return { kind: answer.kind };
  }
  if (answer.status === 404) {
    return { kind: "gone" };
  }
  return answer.status === 403 && !undecided(answer)
    ? { kind: "network", refused: true }
    : { kind: "network" };
}

/** What a reward's button offers this player now. The server decides again on Redeem; this only explains. */
export type RewardAction =
  | "redeem"
  | "sold_out"
  | "not_yet"
  | "ended"
  | "limit"
  | "too_dear"
  | "shop_closed"
  | "desk_finished"
  /** A community goal still locks it (T-306c): the card names the goal; Redeem would answer reward_not_open. */
  | "community_locked"
  /** Reservation is off (FR-1834): an item or experience is bought at the prize desk, not reserved here. */
  | "at_desk";

/** What stops an item or experience before the reward's own checks: the desk's hours, or reservation Off. */
function deskAction(reward: ShopReward, view: ShopView): RewardAction | undefined {
  if (reward.kind === "digital") {
    return undefined;
  }
  // FR-1717, ADR-150: after the desk's last hours, only digital rewards stay redeemable.
  if (view.shop.desk.state === "finished") {
    return "desk_finished";
  }
  return view.shop.reservation ? undefined : "at_desk";
}

export function rewardAction(reward: ShopReward, view: ShopView, now: number): RewardAction {
  if (view.shop.state !== "open") {
    return "shop_closed";
  }
  if (reward.communityLock !== null) {
    return "community_locked";
  }
  const atDesk = deskAction(reward, view);
  if (atDesk !== undefined) {
    return atDesk;
  }
  return stockAction(reward, now) ?? (view.balance < reward.price ? "too_dear" : "redeem");
}

/** What stops a reward on its stock, its window or the player's limit; undefined when none does. */
function stockAction(reward: ShopReward, now: number): RewardAction | undefined {
  if (reward.stockLeft <= 0) {
    return "sold_out";
  }
  if (reward.opensAt !== null && Date.parse(reward.opensAt) > now) {
    return "not_yet";
  }
  if (reward.closesAt !== null && Date.parse(reward.closesAt) <= now) {
    return "ended";
  }
  return reward.perPlayerLimit !== null && reward.heldByMe >= reward.perPlayerLimit
    ? "limit"
    : undefined;
}

/** The sections that have at least one reward, in the shop's own order (FR-516). */
export function sectionsOf(rewards: readonly ShopReward[]): string[] {
  const order = ["featured", "merch", "food", "experiences"];
  const present = new Set(rewards.map((r) => r.section).filter((s): s is string => s !== null));
  return [
    ...order.filter((s) => present.has(s)),
    ...[...present].filter((s) => !order.includes(s)),
  ];
}

/** Whole minutes left to pick up, never below zero (the server returns it once the time passes). */
export function minutesLeft(reservedUntil: string | null, now: number): number {
  return reservedUntil === null
    ? 0
    : Math.max(0, Math.ceil((Date.parse(reservedUntil) - now) / 60_000));
}

/** How a call ends that did nothing, or of which nobody can say it: `network`, with the server's words if it had some. */
export type NotDone =
  | Readonly<{ kind: "refused"; problem: LocalizedText | null }>
  | Readonly<{ kind: "network"; problem?: LocalizedText | null }>
  | Readonly<{ kind: "signed_out" }>;

/** What the server confirmed about one redemption: its state, and what is left to spend and in stock after it. */
export type Settled = Readonly<{
  kind: "done";
  /** As this answer gives it: its name and its reward are the list's to say. */
  redemption: MyRedemption;
  balance: number;
  /** Null when the answer does not say. */
  stockLeft: number | null;
}>;

export type ShopCallAnswer = Settled | NotDone;
type GoalAnswer = Readonly<{ kind: "done"; goalRewardId: string | null }> | NotDone;

function notDone(answer: Exclude<AuthedResult, { kind: "ok" }>): NotDone {
  if (answer.kind === "error") {
    return { kind: undecided(answer) ? "network" : "refused", problem: answer.message };
  }
  return answer.kind === "signed_out" ? { kind: "signed_out" } : { kind: "network" };
}

/** What a call about one redemption came to. An answer that is not the API's own is as good as a lost one. */
function callAnswer(answer: AuthedResult): ShopCallAnswer {
  if (answer.kind !== "ok") {
    return notDone(answer);
  }
  const body = isRecord(answer.body) ? answer.body : {};
  const redemption = redemptionOf(body["redemption"]);
  const { balance, stockLeft } = body;
  if (redemption === undefined || typeof balance !== "number") {
    return { kind: "network" };
  }
  return {
    kind: "done",
    redemption,
    balance,
    stockLeft: typeof stockLeft === "number" ? stockLeft : null,
  };
}

/**
 * Reserves a reward (FR-506) at the price on its button; the server refuses to take another one. One key for one wish: as
 * long as nobody can say whether it happened (`network`), the next tap sends the same key and gets the reservation that was
 * made, never a second one.
 */
export async function reserveReward(
  session: Pick<Session, "request">,
  { id, price }: Pick<ShopReward, "id" | "price">,
  key: string,
): Promise<ShopCallAnswer> {
  return callAnswer(
    await session.request({
      method: "POST",
      path: `/v1/rewards/${encodeURIComponent(id)}/reserve`,
      headers: { "idempotency-key": key },
      body: { price },
    }),
  );
}

/** Gives a reservation back before pickup (FR-513); cancelling twice is harmless. */
export async function cancelRedemption(
  session: Pick<Session, "request">,
  redemptionId: string,
): Promise<ShopCallAnswer> {
  return callAnswer(
    await session.request({
      method: "POST",
      path: `/v1/redemptions/${encodeURIComponent(redemptionId)}/cancel`,
    }),
  );
}

/** Pins a reward as the goal, or clears it with null (FR-517). Sending it again sets the same goal. */
export async function setGoal(
  session: Pick<Session, "request">,
  eventId: string,
  rewardId: string | null,
): Promise<GoalAnswer> {
  const answer = await session.request({
    method: "PUT",
    path: `/v1/events/${encodeURIComponent(eventId)}/goal`,
    body: { rewardId },
  });
  if (answer.kind !== "ok") {
    return notDone(answer);
  }
  return isRecord(answer.body) && "goalRewardId" in answer.body
    ? { kind: "done", goalRewardId: stringOr(answer.body["goalRewardId"]) }
    : { kind: "network" };
}

/** What My QR shows (T-206): rewards ready at a desk or offered by one now, and whether to keep asking. */
export type DeskItemNow = Readonly<{
  /** The reservation's own id, as the event's shop lists it. */
  id: string;
  /** Its event, whose shop knows its picture and what became of it; null from an older API. */
  eventId: string | null;
  kind: string;
  name: Bilingual;
  state: "collecting" | "offered";
  until: string | null;
}>;

/** The desk's offer to sell (T-612, FR-1834): Pay takes the price and hands it over at once. */
export type DeskSaleNow = Readonly<{
  id: string;
  /** Its event, and the prize in that event's shop, which knows its picture; null from an older API. */
  eventId: string | null;
  rewardId: string | null;
  kind: string;
  name: Bilingual;
  price: number;
  until: string | null;
  balanceAfter: number;
  /** The desk's place (Q-364). */
  desk: Bilingual | null;
  /** The shop's rules, before a first redemption only. */
  rules: Bilingual | null;
  /** The player paid for this reward at a desk in the last 2 minutes. */
  justBought: boolean;
  /** The event's own currency, its word and its coin; the default until the API sends one. */
  currency: EventTerms["currency"];
}>;

function saleOf(row: unknown): DeskSaleNow[] {
  if (!isRecord(row) || typeof row["id"] !== "string") {
    return [];
  }
  return [
    {
      id: row["id"],
      eventId: stringOr(row["eventId"]),
      rewardId: stringOr(row["rewardId"]),
      kind: stringOr(row["kind"]) ?? "item",
      name: textOf(row["name"]),
      price: numberOf(row["price"]),
      until: stringOr(row["offerUntil"]),
      balanceAfter: numberOf(row["balanceAfter"]),
      desk: row["desk"] === null || row["desk"] === undefined ? null : textOf(row["desk"]),
      rules: row["rules"] === null || row["rules"] === undefined ? null : textOf(row["rules"]),
      justBought: row["justBought"] === true,
      currency: readEventTerms({ currency: row["currency"] }).currency,
    },
  ];
}

/** What changed hands at a desk: the reservation, and the offer it was paid under when the desk sold it. */
export type DeskHandover = Readonly<{ id: string; saleId: string | null }>;

/** The desk's own word on what it handed over lately; null from an older API, which does not say it. */
const handoversOf = (rows: unknown): readonly DeskHandover[] | null =>
  Array.isArray(rows)
    ? rows.flatMap((row: unknown) =>
        isRecord(row) && typeof row["id"] === "string"
          ? [{ id: row["id"], saleId: stringOr(row["saleId"]) }]
          : [],
      )
    : null;

/**
 * What an answer says of the server's clock: how far it was ahead of this phone's as the answer came, and how long asking
 * took. The truth lies between the two, because part of that time had passed since the server looked at its clock.
 */
export type SaidClock = Readonly<{ aheadMs: number; tookMs: number }>;

/** Null where the answer names no time. */
function clockIn(serverNow: unknown, askedAt: number): SaidClock | null {
  const now = Date.now();
  const aheadMs = typeof serverNow === "string" ? clockOffset(serverNow, now) : NaN;
  return Number.isNaN(aheadMs) ? null : { aheadMs, tookMs: Math.max(0, now - askedAt) };
}

export async function fetchDeskItems(session: Pick<Session, "request">): Promise<
  | Readonly<{
      kind: "items";
      items: readonly DeskItemNow[];
      sales: readonly DeskSaleNow[];
      watch: boolean;
      /** What became of a prize that is no longer listed; null from an older API. */
      handedOver: readonly DeskHandover[] | null;
      /** The clock by which every `until` runs out; null from an older API. */
      clock: SaidClock | null;
    }>
  | Readonly<{ kind: "network" | "signed_out" }>
> {
  const askedAt = Date.now();
  const answer = await session.request({ method: "GET", path: "/v1/me/desk-items" });
  if (answer.kind === "signed_out") {
    return { kind: "signed_out" };
  }
  if (answer.kind !== "ok" || !isRecord(answer.body) || !Array.isArray(answer.body["items"])) {
    return { kind: "network" };
  }
  const items = answer.body["items"].flatMap((row: unknown): DeskItemNow[] =>
    isRecord(row) && typeof row["id"] === "string"
      ? [
          {
            id: row["id"],
            eventId: stringOr(row["eventId"]),
            kind: stringOr(row["kind"]) ?? "item",
            name: textOf(row["name"]),
            state: row["state"] === "offered" ? "offered" : "collecting",
            until: stringOr(row["until"]),
          },
        ]
      : [],
  );
  const sales = Array.isArray(answer.body["sales"]) ? answer.body["sales"].flatMap(saleOf) : [];
  return {
    kind: "items",
    items,
    sales,
    watch: answer.body["watch"] === true,
    handedOver: handoversOf(answer.body["handedOver"]),
    clock: clockIn(answer.body["serverNow"], askedAt),
  };
}

export type DeskCallAnswer = Readonly<{ kind: "done" }> | NotDone;

const deskAnswer = (answer: AuthedResult): DeskCallAnswer =>
  answer.kind === "ok" ? { kind: "done" } : notDone(answer);

/** That a prize changed hands is only the server's own word: an answer without it is as good as a lost one. */
const handedOver = (answer: AuthedResult, status: string): DeskCallAnswer =>
  answer.kind === "ok" && !(isRecord(answer.body) && answer.body["status"] === status)
    ? { kind: "network" }
    : deskAnswer(answer);

/** That an offer is let go is said without a body, so another page's answer never passes for it. */
const letGo = (answer: AuthedResult): DeskCallAnswer =>
  answer.kind === "ok" && answer.status !== 204 ? { kind: "network" } : deskAnswer(answer);

/** That the desk knows is said with the time until which it has the reward ready; without one it is a lost answer. */
const readyUntil = (answer: AuthedResult): DeskCallAnswer =>
  answer.kind === "ok" &&
  !(isRecord(answer.body) && typeof answer.body["collectUntil"] === "string")
    ? { kind: "network" }
    : deskAnswer(answer);

/** Collect (collect first): the reward is ready at the desk for 5 minutes. */
export async function startCollect(
  session: Pick<Session, "request">,
  redemptionId: string,
): Promise<DeskCallAnswer> {
  return readyUntil(
    await session.request({
      method: "POST",
      path: `/v1/redemptions/${encodeURIComponent(redemptionId)}/collect`,
    }),
  );
}

/** Accept the desk's offer (desk offer): the handover is final. The key is the tap's. */
export async function acceptHandover(
  session: Pick<Session, "request">,
  redemptionId: string,
  key: string,
): Promise<DeskCallAnswer> {
  return handedOver(
    await session.request({
      method: "POST",
      path: `/v1/redemptions/${encodeURIComponent(redemptionId)}/accept`,
      headers: { "idempotency-key": key },
    }),
    "handed_over",
  );
}

/** Not now: the offer goes, the reservation stays. */
export async function declineHandover(
  session: Pick<Session, "request">,
  redemptionId: string,
): Promise<DeskCallAnswer> {
  return letGo(
    await session.request({
      method: "POST",
      path: `/v1/redemptions/${encodeURIComponent(redemptionId)}/decline`,
    }),
  );
}

/** Pay for the desk's offer (FR-1834, ADR-137): the price and the handover in one step. The key is the tap's. */
export async function acceptDeskSale(
  session: Pick<Session, "request">,
  saleId: string,
  key: string,
): Promise<DeskCallAnswer> {
  return handedOver(
    await session.request({
      method: "POST",
      path: `/v1/desk-sales/${encodeURIComponent(saleId)}/accept`,
      headers: { "idempotency-key": key },
    }),
    "accepted",
  );
}

/** Not now: the desk's offer ends; nothing is paid. */
export async function declineDeskSale(
  session: Pick<Session, "request">,
  saleId: string,
): Promise<DeskCallAnswer> {
  return letGo(
    await session.request({
      method: "POST",
      path: `/v1/desk-sales/${encodeURIComponent(saleId)}/decline`,
    }),
  );
}

/** Minutes and seconds left, never below zero, for My QR's countdown ("4:05"). */
export function countdown(until: string | null, now: number): string {
  const seconds = until === null ? 0 : Math.max(0, Math.ceil((Date.parse(until) - now) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
