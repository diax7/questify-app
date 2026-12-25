import { EXPEDITION as c } from "@questify/shared";
import { useEffect, useState } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { fullness } from "#src/components/fullness.ts";
import { useTone } from "#src/components/Tone.tsx";
import { beat, ease } from "#src/motion/timing.ts";
import { useReduceMotion } from "#src/motion/settings.ts";

/** Progress towards a goal. It fills from what it showed to what is true now; `label` says it in words. */
export function Meter({
  value,
  goal,
  label,
  tone = "gold",
  height = 10,
  settled = false,
}: Readonly<{
  value: number;
  goal: number;
  label: string;
  tone?: "gold" | "pine";
  height?: number;
  /** It comes with its value already in it and moves only when that changes, for a row a list draws again and again. */
  settled?: boolean;
}>) {
  const moves = useReduceMotion() === false;
  const night = useTone() === "night";
  const full = fullness(value, goal);
  const [fill] = useState(() => new Animated.Value(moves && !settled ? 0 : full));
  useEffect(() => {
    if (!moves) {
      fill.setValue(full);
      return;
    }
    const run = Animated.timing(fill, {
      toValue: full,
      duration: beat.count,
      easing: ease.out,
      useNativeDriver: false,
      isInteraction: false,
    });
    run.start();
    return () => run.stop();
  }, [full, moves, fill]);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(full * 100) }}
      style={[s.track, night && s.dark, { height, borderRadius: height / 2 }]}
    >
      <Animated.View
        style={[
          s.fill,
          tone === "gold" ? s.gold : s.pine,
          {
            borderRadius: height / 2,
            width: fill.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }),
          },
        ]}
      >
        <View style={[s.gleam, { top: Math.max(1, height * 0.18), height: height * 0.22 }]} />
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  track: {
    overflow: "hidden",
    backgroundColor: "#7A542022",
    boxShadow: "inset 0 1px 2px #5A3A1530",
  },
  dark: { backgroundColor: "#FFF9EF2B", boxShadow: "inset 0 1px 2px #00000040" },
  fill: { height: "100%", overflow: "hidden" },
  gold: { backgroundColor: "#D9A146" },
  pine: { backgroundColor: c.pine },
  gleam: {
    position: "absolute",
    left: 5,
    right: 5,
    borderRadius: 4,
    backgroundColor: "#FFFFFF59",
  },
});
