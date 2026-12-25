import { useIsFocused } from "expo-router";
import { useEffect, useRef, useSyncExternalStore } from "react";
import type { FinishedRound, PaidRound, RoundEnd } from "#src/event/finished-rounds.ts";
import { finishedRounds } from "#src/event/my-rounds.ts";

/** The finished round of a quest that still waits to be counted. */
export function useFinishedRound(questId: string): FinishedRound | undefined {
  const read = () => finishedRounds.of(questId);
  return useSyncExternalStore(finishedRounds.subscribe, read, read);
}

/** Hears how a quest's round ended while this screen is in front; the page behind a game stays quiet. */
export function useRoundEnd(questId: string, tell: (end: RoundEnd) => void): void {
  const focused = useIsFocused();
  const latest = useRef(tell);
  latest.current = tell;
  useEffect(
    () => (focused ? finishedRounds.watch(questId, (end) => latest.current(end)) : undefined),
    [questId, focused],
  );
}

/** A round of this event that was paid while its quest was not on the screen. */
export function usePaidRound(eventId: string): PaidRound | undefined {
  const paid = useSyncExternalStore(
    finishedRounds.subscribe,
    finishedRounds.paid,
    finishedRounds.paid,
  );
  return paid.find(({ result }) => result.eventId === eventId);
}
