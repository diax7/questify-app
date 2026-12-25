"use client";

import { useRef, type KeyboardEvent, type PointerEvent, type RefObject } from "react";
import { onMap, partOf, sameSpot, stepOf, type Spot } from "#src/lib/map-board.ts";

/** So far a pointer goes before it carries a pin: less is a press. In pixels. */
const CARRIES = 5;

/** A pin under somebody's pointer: where the pointer and the pin were at first. */
type Gripped = Readonly<{ x: number; y: number; from: Spot }> & { carried: boolean };

/** What comes of a hand on a pin. */
type Follows = Readonly<{
  /** It is somewhere else now: carried by the pointer, or moved by an arrow key. */
  move: (key: string, to: Spot, by: "pointer" | "keys") => void;
  /** The pointer has let go of a pin it carried. */
  drop: (key: string) => void;
  /** The browser took the pointer away. */
  back: () => void;
  /** It was pressed and not carried. */
  press: (key: string) => void;
}>;

/**
 * A pin that is carried over its map by the mouse, a finger or a pen, and moved by the arrow keys. `map` is the box the
 * places are measured in. Each pin spreads what this gives for its key and its place on its button.
 */
export function useGrip(
  map: RefObject<HTMLElement | null>,
  { move, drop, back, press }: Follows,
): (key: string, at: Spot) => object {
  const hand = useRef<Gripped | null>(null);
  // The browser may still send a press after a pin was carried and let go.
  const carried = useRef(false);

  return (key, at) => ({
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      carried.current = false;
      if (event.button === 0) {
        event.currentTarget.setPointerCapture(event.pointerId);
        hand.current = { x: event.clientX, y: event.clientY, from: at, carried: false };
      }
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const held = hand.current;
      const box = map.current;
      if (held === null || box === null) {
        return;
      }
      const gone = { x: event.clientX - held.x, y: event.clientY - held.y };
      held.carried ||= Math.hypot(gone.x, gone.y) >= CARRIES;
      if (held.carried) {
        const by = partOf(gone, { width: box.clientWidth, height: box.clientHeight });
        move(key, onMap({ x: held.from.x + by.x, y: held.from.y + by.y }), "pointer");
      }
    },
    onPointerUp: () => {
      carried.current = hand.current?.carried === true;
      hand.current = null;
      if (carried.current) {
        drop(key);
      }
    },
    onPointerCancel: () => {
      hand.current = null;
      back();
    },
    onClick: () => {
      if (!carried.current) {
        press(key);
      }
      carried.current = false;
    },
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      carried.current = false;
      const to = stepOf(at, event.key, event.shiftKey);
      if (to !== undefined) {
        event.preventDefault();
        if (!sameSpot(to, at)) {
          move(key, to, "keys");
        }
      }
    },
  });
}
