import { useLayoutEffect, useRef, useState } from "react";
import { Animated } from "react-native";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";

/** Where a painting is on its way to its place: a transform for whatever holds it. */
export type Pan = ReturnType<Animated.ValueXY["getTranslateTransform"]>;

/**
 * When a page turns to another part of a painted place, the painting goes there; it never jumps. `part` names what the
 * page looks at, so a window that changes its size moves nothing.
 */
export function usePan(part: string, { x, top }: Readonly<{ x: number; top: number }>): Pan {
  const moves = useReduceMotion() === false;
  const [way] = useState(() => new Animated.ValueXY());
  const last = useRef({ part, x, top });
  useLayoutEffect(() => {
    const from = last.current;
    last.current = { part, x, top };
    if (from.part === part || !moves) return;
    way.setValue({ x: from.x - x, y: from.top - top });
    Animated.timing(way, {
      toValue: { x: 0, y: 0 },
      duration: beat.turn,
      easing: ease.inOut,
      useNativeDriver: nativeDriver,
      isInteraction: false,
    }).start();
  }, [part, x, top, moves, way]);
  return way.getTranslateTransform();
}
