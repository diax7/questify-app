import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import type { View } from "react-native";
import { CURRENCY_ART } from "#src/art/meaning.ts";
import { knownIcon } from "#src/event/amount.ts";
import { useEvent } from "#src/event/EventContext.tsx";
import { useFlight } from "#src/motion/Flight.tsx";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat } from "#src/motion/timing.ts";
import { useAfter } from "#src/motion/use-after.ts";

/** What the purse shows until an amount is in it, and then. */
export type Purse = Readonly<{ before: number; after: number }>;

export type Payment = Readonly<{
  /** Put `field` around it all, `from` on the amount, `to` on the purse and `coins` last in the field. */
  field: RefObject<View | null>;
  from: RefObject<View | null>;
  to: RefObject<View | null>;
  coins: ReactNode;
  /** What the purse shows now; null for an event that shows none. */
  shown: number | null;
  /** The first coins have just reached it: they are heard and it jumps. */
  dropped: boolean;
  /** The amount has been taken in, whether or not coins flew: the other wins have their turn. */
  arrived: boolean;
}>;

const grows = (purse: Purse | null): boolean => purse !== null && purse.after > purse.before;

/** The number the purse shows, before the amount is counted into it and after. */
const shownIn = (purse: Purse | null, counted: boolean): number | null =>
  purse === null ? null : counted ? purse.after : purse.before;

/**
 * Brings what was won into the purse once `start` holds. No coins fly in an event that celebrates calmly, or into a purse
 * whose number does not change; the number and what follows then come at the same moment without them.
 */
export function usePayment(start: boolean, points: number, purse: Purse | null): Payment {
  const { layout, terms } = useEvent();
  const { field, from, to, layer, launch } = useFlight(
    CURRENCY_ART[knownIcon(terms.currency.icon)],
  );
  const moves = useReduceMotion() === false;
  const arrived = useAfter(start, beat.fly);
  const [landed, setLanded] = useState(false);
  const thrown = useRef(false);
  const flies = layout.looks.celebration !== "calm" && points > 0 && grows(purse);
  useEffect(() => {
    if (!start || !flies || thrown.current) return;
    thrown.current = true;
    launch(points, () => setLanded(true));
  }, [start, flies, points, launch]);
  return {
    field,
    from,
    to,
    coins: layer,
    shown: shownIn(purse, flies && moves ? landed : arrived),
    dropped: flies && landed && moves,
    arrived,
  };
}
