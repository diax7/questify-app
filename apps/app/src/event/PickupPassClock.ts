import { useIsFocused } from "expo-router";
import { useEffect, useReducer, useRef } from "react";
import { AppState } from "react-native";
import type { HeldPrize } from "#src/event/held-prizes.ts";
import { useLive } from "#src/event/LiveContext.tsx";
import { minutesLeft } from "#src/event/shop-api.ts";

/** How long the desk holds a prize: until its pickup time, or until a Collect ends that runs past it. Null for no end. */
export function heldUntil({ reservedUntil, collectUntil }: HeldPrize): string | null {
  if (reservedUntil === null || collectUntil === null) return reservedUntil;
  return Date.parse(collectUntil) > Date.parse(reservedUntil) ? collectUntil : reservedUntil;
}

/** Once a deadline passes, wait for the server to confirm the outcome before calling it expired. */
export function pickupNeedsCheck(prize: HeldPrize, now: number) {
  const until = heldUntil(prize);
  return until !== null && !(Date.parse(until) > now);
}

/** The first of these times that is still ahead. */
const nextOf = (times: readonly (string | null)[], now: number): number =>
  Math.min(...times.map((time) => Date.parse(time ?? "")).filter((at) => at > now));

/** When a prize says another number of minutes: relative to its own exact end, not the wall-clock minute. */
function minuteTurn({ reservedUntil, source }: HeldPrize, now: number): number {
  const end = Date.parse(reservedUntil ?? "");
  if (!(end > now)) return Infinity;
  const left = minutesLeft(reservedUntil, now);
  // The minutes of a prize that was won are said in its last hour; until that begins, nothing about it changes.
  const said = source === "shop" ? left : Math.min(left, 61);
  return end - (said - 1) * 60_000;
}

/** When reservations look different (`tick`), and when only the server knows what became of one (`recheck`). */
export function nextPickupChange(prizes: readonly HeldPrize[], now: number) {
  const readyEnds = prizes.map(({ collectUntil }) => collectUntil);
  return {
    tick: Math.min(nextOf(readyEnds, now), ...prizes.map((prize) => minuteTurn(prize, now))),
    recheck: nextOf(prizes.map(heldUntil), now),
  };
}

/** Other times at which a page changes: at `draws` it only looks different, at `reads` the server has the word. */
export type Turns = Readonly<{
  draws: readonly (string | null)[];
  reads: readonly (string | null)[];
}>;
const NO_TURNS: Turns = { draws: [], reads: [] };
/** The server is asked a second past a turn, when it has made it as well. */
const PAST_MS = 1_000;

/** When a page with these reservations and turns draws itself again (`tick`), and when it reads again (`recheck`). */
export function nextChange(prizes: readonly HeldPrize[], { draws, reads }: Turns, now: number) {
  const pickup = nextPickupChange(prizes, now);
  const recheck = Math.min(pickup.recheck, nextOf(reads, now - PAST_MS) + PAST_MS);
  return { tick: Math.min(pickup.tick, recheck, nextOf(draws, now)), recheck };
}

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
const minuteOf = (at: number): number => Math.floor(at / MINUTE_MS);

/**
 * The time of a page: the same number within a minute as long as nothing has come due, so a page that draws itself for
 * another reason, such as a sheet that opens over it, keeps its parts as they are.
 */
function useSteady(now: number, tick: number): number {
  const steady = useRef({ now, tick });
  const { current } = steady;
  if (current.tick !== tick || minuteOf(current.now) !== minuteOf(now))
    steady.current = { now, tick };
  return steady.current.now;
}

/** One timer per visible screen. Redraw locally on minute changes and read again at the actual deadline. */
export function usePickupClock(
  prizes: readonly HeldPrize[],
  refresh: () => void,
  turns: Turns = NO_TURNS,
) {
  const { clockOffsetMs } = useLive();
  const focused = useIsFocused();
  const [drawn, redraw] = useReducer((n: number) => n + 1, 0);
  const fresh = Date.now() + clockOffsetMs;
  const { tick, recheck } = nextChange(prizes, turns, fresh);
  const now = useSteady(fresh, tick);
  const wake = Math.min(tick, now + DAY_MS);
  useEffect(() => {
    if (!focused || !Number.isFinite(tick)) return;
    const timer = setTimeout(
      () => {
        redraw();
        if (Date.now() + clockOffsetMs >= recheck) refresh();
      },
      Math.max(0, wake - Date.now() - clockOffsetMs),
    );
    const watcher = AppState.addEventListener("change", (state) => {
      if (state === "active") redraw();
    });
    return () => {
      clearTimeout(timer);
      watcher.remove();
    };
    // `drawn` sets the timer again after one that rang a moment too early.
  }, [focused, clockOffsetMs, tick, recheck, wake, refresh, drawn]);
  return now;
}
