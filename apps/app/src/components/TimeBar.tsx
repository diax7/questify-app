import { EXPEDITION as c } from "@questify/shared";
import { useEffect, useState } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { useReduceMotion } from "#src/motion/settings.ts";
import { ease } from "#src/motion/timing.ts";

/**
 * Time that runs out, as a bar that empties evenly; without motion it drops a step each second. It is for the eye only:
 * the words beside it say how much is left. `endsAt` is by the phone's own clock, `of` is how long it was at first.
 */
export function TimeBar({
  endsAt,
  of,
  late = false,
}: Readonly<{ endsAt: number; of: number; late?: boolean }>) {
  const moves = useReduceMotion() === false;
  const [left] = useState(() => new Animated.Value(1));
  useEffect(() => {
    const show = () => left.setValue(Math.max(0, Math.min(1, (endsAt - Date.now()) / of)));
    show();
    if (!moves) {
      const steps = setInterval(show, 1000);
      return () => clearInterval(steps);
    }
    const run = Animated.timing(left, {
      toValue: 0,
      duration: Math.max(0, endsAt - Date.now()),
      easing: ease.even,
      useNativeDriver: false,
      isInteraction: false,
    });
    run.start();
    return () => run.stop();
  }, [endsAt, of, moves, left]);
  const width = left.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] });
  return (
    <View aria-hidden style={s.track}>
      <Animated.View style={[s.bar, late && s.late, { width }]} />
    </View>
  );
}

const s = StyleSheet.create({
  track: {
    alignSelf: "stretch",
    height: 8,
    borderRadius: 4,
    overflow: "hidden",
    backgroundColor: "#7A542022",
  },
  bar: { height: "100%", borderRadius: 4, backgroundColor: "#D9A146" },
  late: { backgroundColor: c.error },
});
