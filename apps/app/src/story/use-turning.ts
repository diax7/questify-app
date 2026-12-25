import { useCallback, useEffect, useRef, useState } from "react";
import { PanResponder, type GestureResponderHandlers } from "react-native";
import { swipeStep } from "#src/event/home-content.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { OPENED, goesAside, turned, type Place } from "#src/story/turning.ts";

export type Turning = Place &
  Readonly<{
    turn: (by: 1 | -1) => void;
    /** The same for a tap at a side of the page. A mouse that ends a drag there clicks as well: that click turns nothing. */
    tap: (by: 1 | -1) => void;
    /** Android's Back: one page back, and out of the story from its first page. */
    back: () => void;
    /** A finger that goes sideways over what carries these turns the page, in the direction a person reads. */
    swipe: GestureResponderHandlers;
  }>;

/** Turns the pages of a story by hand: nothing in it goes on by itself. */
export function useTurning(count: number, onLeave: () => void): Turning {
  const { rtl } = useI18n();
  const [place, setPlace] = useState(OPENED);
  const turn = useCallback(
    (by: 1 | -1) => setPlace((current) => turned(current, by, count)),
    [count],
  );
  const first = place.index === 0;
  const back = useCallback(() => (first ? onLeave() : turn(-1)), [first, onLeave, turn]);
  const dragged = useRef(false);
  const tap = useCallback((by: 1 | -1) => (dragged.current ? undefined : turn(by)), [turn]);
  const now = useRef({ rtl, turn });
  useEffect(() => {
    now.current = { rtl, turn };
  }, [rtl, turn]);
  const [swipe] = useState(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, { dx, dy }) => goesAside(dx, dy),
        onPanResponderRelease: (_event, { dx }) => {
          const by = swipeStep(dx, now.current.rtl);
          if (by !== 0) now.current.turn(by);
          dragged.current = true;
          // The click comes with the end of the drag, before anything else.
          setTimeout(() => {
            dragged.current = false;
          }, 0);
        },
      }).panHandlers,
  );
  return { ...place, turn, tap, back, swipe };
}
