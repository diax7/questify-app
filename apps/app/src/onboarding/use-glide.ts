import { useEffect, useState } from "react";
import { Animated } from "react-native";
import { useReduceMotion } from "#src/motion/settings.ts";
import { ease, nativeDriver } from "#src/motion/timing.ts";

/** A value that glides to `goal` whenever that changes, and is there at once without motion. */
export function useGlide(goal: number, duration: number, start = goal): Animated.Value {
  const moves = useReduceMotion() === false;
  const [value] = useState(() => new Animated.Value(start));
  useEffect(() => {
    if (!moves) {
      value.setValue(goal);
      return;
    }
    const run = Animated.timing(value, {
      toValue: goal,
      duration,
      easing: ease.inOut,
      useNativeDriver: nativeDriver,
      isInteraction: false,
    });
    run.start();
    return () => run.stop();
  }, [goal, duration, moves, value]);
  return value;
}
