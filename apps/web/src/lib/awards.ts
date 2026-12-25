import { toWesternDigits, type MessageKey } from "@questify/shared";
import { isRecord } from "#src/lib/is-record.ts";
import type { Page } from "#src/lib/use-pages.ts";

type Translate = (key: MessageKey, values?: Readonly<Record<string, string | number>>) => string;

export type Who = Readonly<{ operator: string | null; staff: string | null }>;

/** One line of a player's points record (GET …/players/{id}/entries). */
export type LedgerLine = Readonly<{
  id: string;
  at: string;
  kind: string;
  scoreDelta: number;
  balanceDelta: number;
  questId: string | null;
  title: Readonly<{ ar: string | null; en: string | null }>;
  reason: string | null;
  by: Who;
  removable: boolean;
  removed: boolean;
  /**
   * The first-N bonus (T-313): on its own line its N and the place shown; on the quest line whose completion earned one
   * not yet removed, its N alone (the remove dialog's hint). Null, or absent from an older API, elsewhere.
   */
  firstBonus?: Readonly<{ slots: number; place: number | null }> | null;
}>;

/** One line of the event's award report (GET …/awards). */
export type ReportLine = Readonly<{
  id: string;
  at: string;
  /** `adjust`: a quest's points changed for completions already made (T-604); its `points` are signed. */
  kind: "quest" | "award" | "removal" | "adjust";
  points: number;
  /** The balance change of the line; an `adjust` that moved only the balance has `points` 0 and shows this one. */
  balanceDelta: number;
  /** `username` is null for a deleted account (T-217). */
  player: Readonly<{ enrollmentId: string; username: string | null }>;
  quest: Readonly<{ id: string; title: Readonly<{ ar: string | null; en: string | null }> }> | null;
  reason: string | null;
  bulkId: string | null;
  by: Who;
  removed: boolean;
}>;

const KINDS: Readonly<Record<string, MessageKey>> = {
  quest: "awards.kind.quest",
  award: "awards.kind.award",
  welcome: "awards.kind.welcome",
  redeem: "awards.kind.redeem",
  redeem_return: "awards.kind.redeemReturn",
  handover: "awards.kind.handover",
  removal: "awards.kind.removal",
  bonus: "awards.kind.bonus",
  community: "awards.kind.community",
  first_bonus: "awards.kind.firstBonus",
  session: "awards.kind.session",
  adjust: "awards.kind.adjust",
};

/** A first-N bonus line's label, "First-50 bonus, place 3"; undefined for any other line. */
export function firstBonusLabel(
  t: Translate,
  line: Pick<LedgerLine, "kind" | "firstBonus">,
  format: (value: number) => string,
): string | undefined {
  const bonus = line.firstBonus ?? null;
  return line.kind === "first_bonus" && bonus !== null && bonus.place !== null
    ? t("record.firstBonus", { slots: format(bonus.slots), place: format(bonus.place) })
    : undefined;
}

/** The remove dialog's hint on a quest line whose completion also earned the first-N bonus, or undefined. */
export function removeBonusHint(
  t: Translate,
  line: Pick<LedgerLine, "kind" | "firstBonus">,
  format: (value: number) => string,
): string | undefined {
  const bonus = line.firstBonus ?? null;
  return line.kind === "quest" && bonus !== null
    ? t("awards.removeBonusHint", { slots: format(bonus.slots) })
    : undefined;
}

/**
 * A report line's sign and size: a removal takes points away (its `points` are the amount it reversed), an `adjust`
 * carries its own sign (a lowered quest is negative; one that moved only the balance shows the balance change instead
 * of "+0"), and every other line adds.
 */
export function reportAmount(line: Pick<ReportLine, "kind" | "points" | "balanceDelta">): {
  sign: "+" | "−";
  size: number;
} {
  if (line.kind === "removal") return { sign: "−", size: line.points };
  if (line.kind !== "adjust") return { sign: "+", size: line.points };
  const change = line.points === 0 ? line.balanceDelta : line.points;
  return change < 0 ? { sign: "−", size: -change } : { sign: "+", size: change };
}

/** The record's label for an entry kind; a kind this dashboard does not know reads as a balance change. */
export const kindKey = (kind: string): MessageKey => KINDS[kind] ?? "history.other";

/** What an entry of a person's record moved: the score, or the balance alone for a reserved prize; 0 for a handover. */
export const movedBy = ({
  scoreDelta,
  balanceDelta,
}: Pick<LedgerLine, "scoreDelta" | "balanceDelta">): number =>
  scoreDelta === 0 ? balanceDelta : scoreDelta;

/** A change of points with its sign: "+40", "−12". It is read from left to right in both languages. */
export const signed = (change: number, format: (value: number) => string): string =>
  `${change < 0 ? "−" : "+"}${format(Math.abs(change))}`;

/** The limits of what editors and operators give by hand (FR-310): at once, and to one person in a day. */
export type Caps = Readonly<{ each: number; day: number }>;

/** The limits in the answer of `GET …/awards`; undefined for another shape. */
export function readCaps(body: unknown): Caps | undefined {
  const caps = isRecord(body) ? body["caps"] : undefined;
  return isRecord(caps) && typeof caps["each"] === "number" && typeof caps["day"] === "number"
    ? { each: caps["each"], day: caps["day"] }
    : undefined;
}

/** The most the API takes for each limit. */
export const CAPS_MOST: Caps = { each: 100_000, day: 1_000_000 };

/** One answer of a player's record, as a page of it; undefined for another shape. */
export function readRecord(body: unknown): Page<LedgerLine, null> | undefined {
  if (!isRecord(body) || !Array.isArray(body["entries"])) {
    return undefined;
  }
  const page = body as { entries: LedgerLine[]; nextCursor: string | null };
  return { rows: page.entries, next: page.nextCursor, extra: null };
}

/** One answer of the award report, with the limits the API sends along; undefined for another shape. */
export function readReport(body: unknown): Page<ReportLine, Caps> | undefined {
  const caps = readCaps(body);
  if (caps === undefined || !isRecord(body) || !Array.isArray(body["awards"])) {
    return undefined;
  }
  const page = body as { awards: ReportLine[]; nextCursor: string | null };
  return { rows: page.awards, next: page.nextCursor, extra: caps };
}

/** Who made an entry: an operator's @username or a staff user's email; nobody for the player's own scans. */
export function whoOf(by: Who): string | null {
  if (by.operator !== null) {
    return `@${by.operator}`;
  }
  return by.staff;
}

/** A whole number from 1 to `most` typed in a field, with the digits of any keyboard; undefined for anything else. */
export function wholeNumber(typed: string, most: number): number | undefined {
  const value = Number(toWesternDigits(typed).trim());
  return Number.isInteger(value) && value >= 1 && value <= most ? value : undefined;
}

/** The most points the API gives at once. */
export const POINTS_MAX = 100_000;

/** Points typed in a field, or undefined. */
export const pointsOf = (typed: string): number | undefined => wholeNumber(typed, POINTS_MAX);

/** The most characters of a reason the API takes. */
export const REASON_MAX = 300;

/** A reason the API will take: 1 to 300 characters after trimming. */
export const reasonOk = (typed: string): boolean => {
  const length = typed.trim().length;
  return length >= 1 && length <= REASON_MAX;
};

/**
 * The words for an over-the-cap answer (FR-310): the limit per award, or what is left today. Undefined for any other
 * answer, which keeps the API's own message.
 */
export function capProblem(body: unknown, t: Translate): string | undefined {
  if (typeof body !== "object" || body === null) {
    return undefined;
  }
  const { code, details } = body as {
    code?: unknown;
    details?: { cap?: unknown; limit?: unknown; left?: unknown };
  };
  if (code !== "over_cap" || details === undefined) {
    return undefined;
  }
  return details.cap === "day"
    ? t("awards.overDay", { left: Number(details.left) })
    : t("awards.overEach", { limit: Number(details.limit) });
}
