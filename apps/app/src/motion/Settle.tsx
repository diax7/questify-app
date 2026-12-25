import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated } from "react-native";
import { rowOffset } from "#src/motion/plan.ts";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";

/**
 * A row of an ordered list that glides from its old place to its new one when the order changes. The list renders its
 * rows in the new order with a stable `key`; `index` and the fixed `height` say how far each one travels.
 */
export function Settle({
  index,
  height,
  children,
}: Readonly<{ index: number; height: number; children: ReactNode }>) {
  const moves = useReduceMotion() === false;
  const before = useRef<number | undefined>(undefined);
  const [offset] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const from = rowOffset(before.current, index, height);
    before.current = index;
    if (!moves || from === 0) {
      offset.setValue(0);
      return;
    }
    offset.setValue(from);
    const run = Animated.timing(offset, {
      toValue: 0,
      duration: beat.reveal,
      easing: ease.out,
      useNativeDriver: nativeDriver,
      isInteraction: false,
    });
    run.start();
    return () => run.stop();
  }, [index, height, moves, offset]);
  return <Animated.View style={{ transform: [{ translateY: offset }] }}>{children}</Animated.View>;
}
