import { toLocalInput, type Economy, type Language } from "@questify/shared";
import { isRecord } from "#src/lib/is-record.ts";
import {
  DESK_WINDOWS,
  nextDay,
  runsLow,
  type DeskView,
  type RewardView,
  type ShopSettings,
  type ShopState,
  type WindowDraft,
} from "#src/lib/rewards.ts";

/** The rewards shop as its team reads it: the settings, and every reward in the order players see them. */
export type Shelf = Readonly<{ shop: ShopSettings; rewards: readonly RewardView[] }>;

export const readShelf = (body: unknown): Shelf | undefined =>
  isRecord(body) && isRecord(body["shop"]) && Array.isArray(body["rewards"])
    ? (body as Shelf)
    : undefined;

/** How a reward's stock stands: `none` was never given any, `out` is all taken, `low` soon will be. */
export type Standing = "none" | "out" | "low" | "fine";

export function standingOf(reward: RewardView): Standing {
  if (reward.stock === 0) return "none";
  if (reward.stockLeft <= 0) return "out";
  return reward.lowCodes || runsLow(reward) ? "low" : "fine";
}

/**
 * How a reward stands while the shop is in this state. Before it opens nothing has been taken, so only one without any
 * stock is worth a word, and once it is closed nobody asks for more.
 */
export function standingIn(state: ShopState, reward: RewardView): Standing {
  const standing = standingOf(reward);
  if (state === "open" || (state === "not_open" && standing === "none")) {
    return standing;
  }
  return "fine";
}

/**
 * The shelf in two parts: what runs out, the emptiest first, then the others in the order players see them. What is all
 * taken runs out as well: the number on the overview and in the menu, which lead here, counts both.
 */
export function shelfParts(
  state: ShopState,
  rewards: readonly RewardView[],
): Readonly<{ short: readonly RewardView[]; others: readonly RewardView[] }> {
  const runsOut = (reward: RewardView) => ["low", "out"].includes(standingIn(state, reward));
  return {
    short: rewards.filter(runsOut).toSorted((one, other) => one.stockLeft - other.stockLeft),
    others: rewards.filter((reward) => !runsOut(reward)),
  };
}

/** What became of the pieces that players took: still waiting for them, or theirs. */
export type Taken = Readonly<{ reserved: number; collected: number }>;

type Sold = Economy["rewards"][number];

/** The event's economy counts everything that was taken, also what is only reserved and may never be collected. */
export const takenOf = ({ redeemed, unclaimed }: Pick<Sold, "redeemed" | "unclaimed">): Taken => ({
  reserved: unclaimed,
  collected: Math.max(0, redeemed - unclaimed),
});

/** By reward; empty while the economy could not be read. */
export const takenByReward = (economy: Economy | undefined): ReadonlyMap<string, Taken> =>
  new Map((economy?.rewards ?? []).map((sold) => [sold.id, takenOf(sold)]));

/** When the prize desk is open, for one line: the whole time, until when, from when again, or no more. */
export type DeskOpening =
  | Readonly<{ kind: "always" | "over" }>
  | Readonly<{ kind: "open" | "later"; at: Date }>;

export function deskOpening({ hours }: Pick<DeskView, "hours">, now: number): DeskOpening {
  if (hours === null) return { kind: "always" };
  const next = hours.find(({ closesAt }) => Date.parse(closesAt) > now);
  if (next === undefined) return { kind: "over" };
  return Date.parse(next.opensAt) <= now
    ? { kind: "open", at: new Date(next.closesAt) }
    : { kind: "later", at: new Date(next.opensAt) };
}

/** Whether the shelf holds something that is handed over at the desk, so the desk needs a place (FR-1716). */
export const needsDesk = (rewards: readonly RewardView[]): boolean =>
  rewards.some(({ kind }) => kind === "item");

/**
 * The desk's hours as the event itself runs: from its first hour to its last on each of its days, at most as many as the
 * API takes. What a team starts from instead of an empty form.
 */
export function eventWindows(
  { startsAt, endsAt }: Readonly<{ startsAt: string; endsAt: string }>,
  timeZone: string,
): readonly WindowDraft[] {
  const start = toLocalInput(new Date(startsAt), timeZone);
  const end = toLocalInput(new Date(endsAt), timeZone);
  const overnight = end.slice(11) <= start.slice(11);
  const windows: WindowDraft[] = [];
  for (
    let opensAt = start;
    opensAt < end && windows.length < DESK_WINDOWS;
    opensAt = nextDay(opensAt)
  ) {
    const sameDay = `${opensAt.slice(0, 10)}${end.slice(10)}`;
    const closesAt = overnight ? nextDay(sameDay) : sameDay;
    windows.push({ opensAt, closesAt: closesAt < end ? closesAt : end });
  }
  return windows;
}

/** Lengths of the pickup time people choose from, in minutes. */
const PICKUPS = [15, 30, 60, 120, 240, 480, 720, 1440, 2880, 4320, 10_080] as const;

/** The choices of the pickup time, with the one that is saved among them. */
export const pickupChoices = (saved: number): readonly number[] =>
  [...new Set([...PICKUPS, saved])].toSorted((one, other) => one - other);

/** A length of time that stands alone, in the largest unit that holds it whole: "2 hours", «ساعتان». */
export function pickupText(minutes: number, language: Language): string {
  const [value, unit] =
    minutes % 1440 === 0
      ? [minutes / 1440, "day"]
      : minutes % 60 === 0
        ? [minutes / 60, "hour"]
        : [minutes, "minute"];
  return new Intl.NumberFormat(`${language}-u-nu-latn`, {
    style: "unit",
    unit: String(unit),
    unitDisplay: "long",
  }).format(Number(value));
}

const DAY_MS = 86_400_000;

/** When the shop closes if it stays open for this many days after the event's end; null for what is not a number of days. */
export function closingAt(endsAt: string, days: number): Date | null {
  return Number.isInteger(days) && days >= 0 ? new Date(Date.parse(endsAt) + days * DAY_MS) : null;
}
