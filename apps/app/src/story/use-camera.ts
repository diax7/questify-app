import { useEffect, useRef, useState } from "react";
import { Animated } from "react-native";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";

/**
 * Where the camera is between its places (`Finish`): -1 is the one before the story. It glides to `page`, slowly the first
 * time, and is there at once without motion.
 */
export function useCamera(page: number): Animated.Value {
  const reduce = useReduceMotion();
  const [at] = useState(() => new Animated.Value(-1));
  const from = useRef(-1);
  useEffect(() => {
    if (reduce === undefined) return;
    const opens = from.current === -1;
    from.current = page;
    if (reduce) {
      at.setValue(page);
      return;
    }
    const run = Animated.timing(at, {
      toValue: page,
      duration: opens ? beat.dusk : beat.turn,
      easing: ease.inOut,
      useNativeDriver: nativeDriver,
      isInteraction: false,
    });
    run.start();
    return () => run.stop();
  }, [at, page, reduce]);
  return at;
}
