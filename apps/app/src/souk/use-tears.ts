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

/** Which tickets the player can see on the page now: with nothing over it all of them, else the `open` one on its sheet. */
const seenWith = (sheets: number, open: string | undefined) => (id: string) =>
  open === undefined ? sheets === 0 : id === open && sheets <= 1;

/**
 * Tears the tickets the desk has taken since this phone last showed them waiting, each of them once (PE-36), as soon as
 * the player can see it: on the page, or on the sheet of the one that is `open`. `view` is the shop `listed`, with what was
 * torn under My QR already used.
 */
export function useTears(eventId: string, listed: ShopView, open: string | undefined) {
  const memory = useTicketMemory(eventId);
  const before = memory?.torn;
  const view = useMemo(() => withTorn(listed, before), [listed, before]);
  const tickets = view.redemptions;
  const here = useIsFocused();
  const sheets = useOpenSheets();
  const moves = useReduceMotion() === false;
  /** Everything torn while the player was here, and of it what is being torn now. */
  const [torn, setTorn] = useState<readonly string[]>([]);
  const [playing, setPlaying] = useState<readonly string[]>([]);
  const [stage, setStage] = useState<Tear>("torn");
  useEffect(() => void recallTickets(keyValueStore, eventId), [eventId]);
  useEffect(() => {
    if (memory === null || !here) return;
    const taken = takenOf(tickets, memory.live);
    const seen = taken.filter(seenWith(sheets, open));
    if (seen.length > 0) {
      // Nor does My QR tear it any more, when the player had said yes there and gone.
      seen.forEach(noteTold);
      setTorn((already) => [...already, ...seen]);
      setPlaying(seen);
      setStage(moves ? "whole" : "torn");
    }
    // Forgotten as its tear begins: a ticket is never torn twice, whatever happens to the page meanwhile. One that is out
    // of sight is kept until it can be seen.
    const live = [...waitingOf(tickets), ...taken.filter((id) => !seen.includes(id))];
    if (!sameTickets(live, memory.live)) void noteTickets(keyValueStore, eventId, { live });
  }, [tickets, memory, here, sheets, open, moves, eventId]);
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
