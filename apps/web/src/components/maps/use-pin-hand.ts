"use client";

import { useEffect, useRef, useState } from "react";
import { usePinSaving, type Saves } from "#src/components/maps/use-pin-saving.ts";
import { useStage } from "#src/components/organizer/use-stage.ts";
import type { Spot } from "#src/lib/map-board.ts";
import type { Unplaced } from "#src/lib/map-unplaced.ts";

/** So long after its last step a pin that is moved by the arrow keys counts as put down. */
const RESTS_MS = 900;

/** What is in the hand, where it is over the map, and what moves it. */
type Held = Readonly<{ key: string; at: Spot; by: "pointer" | "keys" }>;

/** Calls `run` as it is at that moment, `ms` after the last change of `since`; not while `since` is null. */
function useRest(since: Held | null, run: () => void): void {
  const now = useRef(run);
  useEffect(() => {
    now.current = run;
  });
  useEffect(() => {
    if (since === null) {
      return undefined;
    }
    const rest = setTimeout(() => now.current(), RESTS_MS);
    return () => clearTimeout(rest);
  }, [since]);
}

/** Hears the Escape key while there is something to put back. */
function useEscape(on: boolean, back: () => void): void {
  const now = useRef(back);
  useEffect(() => {
    now.current = back;
  });
  useEffect(() => {
    if (!on) {
      return undefined;
    }
    const escape = ({ key }: KeyboardEvent) => {
      if (key === "Escape") {
        now.current();
      }
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [on]);
}

/**
 * What a hand does on one map: it moves its pins, and gives a place to something that has none yet. `focus` puts the
 * keyboard on a pin or, with nothing, back on what it was taken from.
 */
export function usePinHand(saves: Saves, focus: (pin: string | undefined, from: string) => void) {
  const live = useStage().stage === "live";
  const { put, move, place, dialog } = usePinSaving(saves);
  const [held, setHeld] = useState<Held | null>(null);
  /** Something without a pin that somebody took from the list. */
  const [taken, setTaken] = useState<Unplaced | null>(null);
  // The hand lets go before the last step has been drawn.
  const latest = useRef<Held | null>(null);
  const hold = (next: Held | null) => {
    latest.current = next;
    setHeld(next);
  };
  const drop = () => {
    const now = latest.current;
    hold(null);
    if (now === null) {
      return;
    }
    if (now.key !== taken?.key) {
      move(now.key, now.at);
      return;
    }
    place(taken, now.at, (id) => {
      setTaken((thing) => (thing?.key === now.key ? null : thing));
      focus(id, now.key);
    });
  };
  const back = () => {
    hold(null);
    setTaken(null);
    if (taken !== null) {
      focus(undefined, taken.key);
    }
  };
  // While people play, moving asks a question: it waits until somebody leaves the pin.
  useRest(held?.by === "keys" && held.key !== taken?.key && !live ? held : null, drop);
  useEscape(held !== null, back);
  return {
    held,
    taken,
    /** Where a pin is drawn. */
    at: (id: string, saved: Spot): Spot => (held?.key === id ? held.at : (put[id] ?? saved)),
    hold,
    /** Takes something from the list, over a free place of the map. */
    take: (thing: Unplaced, at: Spot) => {
      setTaken(thing);
      hold({ key: thing.key, at, by: "keys" });
    },
    drop,
    back,
    dialog,
  };
}

export type PinHand = ReturnType<typeof usePinHand>;
