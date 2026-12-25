import { useEffect, useState, type ReactNode } from "react";
import { Animated, type StyleProp, type ViewStyle } from "react-native";
import { enterDelay } from "#src/motion/plan.ts";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";

/**
 * Something that arrives: it fades in and rises a little, once. `index` staggers the items of a list. Without motion,
 * and until the phone has said, it is simply there. `when` holds it back with its place kept free, for what has its turn
 * later in a moment; `from` below 1 lets it grow into its size.
 */
export function Enter({
  index = 0,
  rise = 14,
  from = 1,
  when = true,
  style,
  children,
}: Readonly<{
  index?: number;
  rise?: number;
  from?: number;
  when?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}>) {
  const moves = useReduceMotion() === false;
  const [value] = useState(() => new Animated.Value(moves || !when ? 0 : 1));
  useEffect(() => {
    if (!when || !moves) {
      value.setValue(when ? 1 : 0);
      return;
    }
    const run = Animated.timing(value, {
      toValue: 1,
      duration: beat.arrive,
      delay: enterDelay(index, beat.stagger),
      easing: from < 1 ? ease.settle : ease.out,
      useNativeDriver: nativeDriver,
      isInteraction: false,
    });
    run.start();
    return () => run.stop();
  }, [moves, when, index, from, value]);
  const translateY = value.interpolate({ inputRange: [0, 1], outputRange: [rise, 0] });
  const scale = value.interpolate({ inputRange: [0, 1], outputRange: [from, 1] });
  return (
    <Animated.View style={[style, { opacity: value, transform: [{ translateY }, { scale }] }]}>
      {children}
    </Animated.View>
  );
}
