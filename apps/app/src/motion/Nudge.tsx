import { useEffect, useState, type ReactNode } from "react";
import { Animated } from "react-native";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";

/** A small jump of what has just been given something, such as the purse, each time `cue` turns true. */
export function Nudge({ cue, children }: Readonly<{ cue: boolean; children: ReactNode }>) {
  const moves = useReduceMotion() === false;
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!cue || !moves) {
      value.setValue(0);
      return;
    }
    const to = (toValue: number, duration: number) =>
      Animated.timing(value, {
        toValue,
        duration,
        easing: ease.out,
        useNativeDriver: nativeDriver,
        isInteraction: false,
      });
    const run = Animated.sequence([to(1, beat.press), to(0, beat.arrive)]);
    run.start();
    return () => run.stop();
  }, [cue, moves, value]);
  const scale = value.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] });
  return <Animated.View style={{ transform: [{ scale }] }}>{children}</Animated.View>;
}
