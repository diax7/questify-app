import type { HeldPrize, HeldPrizes } from "#src/event/held-prizes.ts";
import type { Win } from "#src/event/home-api.ts";
import { pickupNeedsCheck } from "#src/event/PickupPassClock.ts";
import { minutesLeft } from "#src/event/shop-api.ts";
import type { DeskInfo } from "#src/operator/desk.ts";

/** A prize that waits to be collected; `rank` is the place it was won with. */
export type WaitingPrize = HeldPrize & Readonly<{ rank: number | null }>;

const asPrize = (win: Win): WaitingPrize => ({
  id: win.redemptionId,
  name: win.prize.name,
  reservedUntil: win.claimUntil,
  collectUntil: null,
  source: "rank",
  rank: win.rank,
});

/**
 * The prizes to collect, the one won in the ranking first. Home names that one and the desk's list holds it as well: it
 * stands here once, also while the list has not been read. A prize whose time just passed waits for the server's word.
 */
export function prizesWaiting(
  held: HeldPrizes | null,
  win: Win | null,
  now: number,
): readonly WaitingPrize[] {
  const prizes: readonly WaitingPrize[] = (held?.prizes ?? []).map((prize) => ({
    ...prize,
    rank: prize.id === win?.redemptionId ? win.rank : null,
  }));
  const missing = win !== null && !prizes.some((prize) => prize.id === win.redemptionId);
  return [...(missing ? [asPrize(win)] : []), ...prizes]
    .filter((prize) => !pickupNeedsCheck(prize, now))
    .sort((a, b) => Number(b.rank !== null) - Number(a.rank !== null));
}

/** What is left to collect a prize: the minutes in the last hour, before that the time it ends; null for no end. */
export type TimeLeft = Readonly<{ kind: "minutes"; minutes: number }> | Readonly<{ kind: "until" }>;

export function timeLeft(prize: Pick<HeldPrize, "reservedUntil">, now: number): TimeLeft | null {
  if (prize.reservedUntil === null) return null;
  const minutes = minutesLeft(prize.reservedUntil, now);
  return minutes <= 60 ? { kind: "minutes", minutes } : { kind: "until" };
}

/** When the prize desk is open, as far as it matters now; `open` is a desk without hours. */
export type DeskTime =
  | Readonly<{ kind: "until" | "opens"; at: string }>
  | Readonly<{ kind: "open" | "closed" }>;

export function deskTime(desk: Pick<DeskInfo, "state" | "hours">, now: number): DeskTime {
  const ahead = (desk.hours ?? [])
    .filter((window) => Date.parse(window.closesAt) > now)
    .sort((a, b) => Date.parse(a.opensAt) - Date.parse(b.opensAt));
  const next = ahead[0];
  if (desk.state === "open")
    return next === undefined || Date.parse(next.opensAt) > now
      ? { kind: "open" }
      : { kind: "until", at: next.closesAt };
  // The server says closed: a window that has begun by the phone's clock is not one to wait for.
  const later = ahead.find((window) => Date.parse(window.opensAt) > now);
  return desk.state === "finished" || later === undefined
    ? { kind: "closed" }
    : { kind: "opens", at: later.opensAt };
}
