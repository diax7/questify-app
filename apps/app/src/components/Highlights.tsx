import { useEffect, useState, type ReactNode } from "react";
import { Animated } from "react-native";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";

/** What it holds hops once when `cue` changes, as a tab does that was chosen. The hit area and the words beside it stay. */
export function Lift({
  cue,
  children,
}: Readonly<{ cue?: string | undefined; children: ReactNode }>) {
  const moves = useReduceMotion() === false && cue !== undefined;
  const [value] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!moves) {
      value.setValue(1);
      return undefined;
    }
    value.setValue(0);
    const motion = Animated.timing(value, {
      toValue: 1,
      duration: beat.arrive,
      easing: ease.even,
      useNativeDriver: nativeDriver,
      isInteraction: false,
    });
    motion.start();
    return () => motion.stop();
  }, [cue, moves, value]);
  const y = value.interpolate({
    inputRange: [0, 0.12, 0.34, 0.58, 0.78, 1],
    outputRange: [0, 1, -6, 0, -1.5, 0],
  });
  const scale = value.interpolate({
    inputRange: [0, 0.12, 0.36, 0.7, 1],
    outputRange: [1, 0.94, 1.08, 0.985, 1],
  });
  return (
    <Animated.View style={{ transform: [{ translateY: y }, { scale }] }}>{children}</Animated.View>
  );
}
