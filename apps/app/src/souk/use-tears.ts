import { useIsFocused } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { keyValueStore } from "#src/api/app-session.ts";
import { useMoment, useOpenSheets } from "#src/components/sheet-count.ts";
import type { ShopView } from "#src/event/shop-api.ts";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat } from "#src/motion/timing.ts";
import type { Tear } from "#src/souk/tear.ts";
import {
  noteTickets,
  recallTickets,
  sameTickets,
  takenOf,
  useTicketMemory,
  waitingOf,
  withTorn,
} from "#src/souk/ticket-memory.ts";
import { noteTold } from "#src/souk/yeses.ts";

/** The ticket is seen whole for a moment, so the player knows which one it is, and is torn then. */
const SEEN = beat.reveal;
/** After this the tear is over, with the seal and the paper that turns. */
const DONE = SEEN + beat.arrive + beat.press + beat.stamp + beat.arrive;

/**
 * Tears the tickets the desk has taken since this phone last showed them waiting, each of them once (PE-36), as soon as
 * the player looks at the page with nothing else over it. `over` is how many sheets of the page itself may lie there.
 * `view` is the shop `listed`, with what was torn under My QR already used.
 */
export function useTears(eventId: string, listed: ShopView, over: number) {
  const memory = useTicketMemory(eventId);
  const before = memory?.torn;
  const view = useMemo(() => withTorn(listed, before), [listed, before]);
  const tickets = view.redemptions;
  const here = useIsFocused();
  const calm = useOpenSheets() <= over;
  const moves = useReduceMotion() === false;
  /** Everything torn while the player was here, and of it what is being torn now. */
  const [torn, setTorn] = useState<readonly string[]>([]);
  const [playing, setPlaying] = useState<readonly string[]>([]);
  const [stage, setStage] = useState<Tear>("torn");
  useEffect(() => void recallTickets(keyValueStore, eventId), [eventId]);
  useEffect(() => {
    if (memory === null || !here) return;
    const waiting = waitingOf(tickets);
    const taken = takenOf(tickets, memory.live);
    if (taken.length > 0) {
      if (!calm) return;
      // Nor does My QR tear it any more, when the player had said yes there and gone.
      taken.forEach(noteTold);
      setTorn((already) => [...already, ...taken]);
      setPlaying(taken);
      setStage(moves ? "whole" : "torn");
    }
    // Forgotten as its tear begins: a ticket is never torn twice, whatever happens to the page meanwhile.
    if (!sameTickets(waiting, memory.live))
      void noteTickets(keyValueStore, eventId, { live: waiting });
  }, [tickets, memory, here, calm, moves, eventId]);
  const plays = stage !== "torn";
  useEffect(() => {
    if (!plays) return undefined;
    const timers = [
      setTimeout(() => setStage("tears"), SEEN),
      setTimeout(() => setStage("torn"), DONE),
    ];
    return () => timers.forEach(clearTimeout);
  }, [plays]);
  // When the player goes, what was torn joins the used ones.
  useEffect(() => (here ? undefined : setTorn([])), [here]);
  useMoment(plays);
  const tearOf = (id: string): Tear => (playing.includes(id) ? stage : "torn");
  return { view, torn, tearOf };
}

export type Tears = ReturnType<typeof useTears>;
