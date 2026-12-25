import { useEffect, useState, type ReactNode } from "react";
import { Animated, type StyleProp, type ViewStyle } from "react-native";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";

/**
 * A thing that is exchanged before your eyes: the old one shrinks away and the new one settles in its place. `children`
 * draws whichever of the two is there. Without motion the new one is there at once.
 */
export function Swap<Value extends string | null>({
  value,
  from = 0.7,
  style,
  children,
}: Readonly<{
  value: Value;
  /** How small it gets on its way out and in. */
  from?: number;
  style?: StyleProp<ViewStyle>;
  children: (value: Value) => ReactNode;
}>) {
  const moves = useReduceMotion() === false;
  const [drawn, setDrawn] = useState(value);
  const [there] = useState(() => new Animated.Value(1));
  const leaves = drawn !== value;
  useEffect(() => {
    if (!moves) {
      there.setValue(1);
      setDrawn(value);
      return;
    }
    const run = Animated.timing(there, {
      toValue: leaves ? 0 : 1,
      duration: leaves ? beat.press : beat.arrive,
      easing: leaves ? ease.in : ease.settle,
      useNativeDriver: nativeDriver,
      isInteraction: false,
    });
    run.start(({ finished }) => {
      if (finished && leaves) setDrawn(value);
    });
    return () => run.stop();
  }, [value, leaves, moves, there]);
  const scale = there.interpolate({ inputRange: [0, 1], outputRange: [from, 1] });
  const opacity = there.interpolate({
    inputRange: [0, 0.6],
    outputRange: [0, 1],
    extrapolate: "clamp",
  });
  return (
    <Animated.View style={[style, { opacity, transform: [{ scale }] }]}>
      {children(moves ? drawn : value)}
    </Animated.View>
  );
}
