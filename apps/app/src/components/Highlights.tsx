import type { ReactNode } from "react";
import { useEffect, useRef } from "react";
import { Animated, Easing, Platform, StyleSheet, View } from "react-native";
import { useReduceMotion } from "#src/motion/settings.ts";

const native = Platform.OS !== "web";

/** A single response to a selection. The final state and touch target are present from frame one. */
function useBeat(cue: string | number | undefined, duration: number) {
  const reduce = useReduceMotion();
  const value = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    value.stopAnimation();
    if (reduce !== false || cue === undefined) {
      value.setValue(1);
      return;
    }
    value.setValue(0);
    const motion = Animated.timing(value, {
      toValue: 1,
      duration,
      easing: Easing.linear,
      useNativeDriver: native,
      isInteraction: false,
    });
    motion.start();
    return () => motion.stop();
  }, [cue, reduce, value, duration]);
  return value;
}

/** A sprung pedestal lift. No transforms on the hit area or adjacent labels. */
export function Lift({
  cue,
  children,
  high = false,
}: {
  cue?: string | number | undefined;
  children: ReactNode;
  high?: boolean;
}) {
  const value = useBeat(cue, high ? 530 : 325);
  const y = value.interpolate({
    inputRange: [0, 0.12, 0.34, 0.58, 0.78, 1],
    outputRange: [0, 1, high ? -14 : -6, 0, -1.5, 0],
  });
  const scale = value.interpolate({
    inputRange: [0, 0.12, 0.36, 0.7, 1],
    outputRange: [1, 0.94, 1.08, 0.985, 1],
  });
  return (
    <Animated.View style={{ transform: [{ translateY: y }, { scale }] }}>{children}</Animated.View>
  );
}
/** Short arcs of light at selection and payout, then no timers, frame work or event interception. */
export function Sparks({
  cue,
  spread = 48,
}: {
  cue?: number | string | undefined;
  spread?: number;
}) {
  const v = useBeat(cue, 780);
  const opacity = v.interpolate({ inputRange: [0, 0.12, 0.48, 1], outputRange: [0, 1, 1, 0] });
  const scale = v.interpolate({ inputRange: [0, 0.2, 0.6, 1], outputRange: [0.2, 1, 0.75, 0.1] });
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      {[-0.97, -0.7, -0.26, 0.19, 0.63, 1].map((x, i) => {
        const h = spread * (1.15 - Math.abs(x) * 0.66 + (i % 2) * 0.28);
        const dx = v.interpolate({ inputRange: [0, 1], outputRange: [0, x * spread] });
        const dy = v.interpolate({
          inputRange: [0, 0.2, 0.45, 0.67, 1],
          outputRange: [0, -0.7 * h, -h, -0.87 * h, -0.28 * h],
        });
        return (
          <Animated.View
            key={x}
            style={[
              styles.ember,
              {
                opacity,
                transform: [{ translateX: dx }, { translateY: dy }, { scale }, { rotate: "45deg" }],
              },
            ]}
          >
            <View style={styles.shine} />
          </Animated.View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  ember: {
    position: "absolute",
    start: "50%",
    top: "50%",
    width: 7,
    height: 7,
    borderRadius: 2,
    marginStart: -3,
    marginTop: -4,
    backgroundColor: "#FFFCE5",
    borderWidth: 1,
    borderColor: "#FFE964",
    boxShadow: "0 0 6px 2px #FF9B1C",
  },
  shine: {
    width: 13,
    height: 2,
    position: "absolute",
    top: 1,
    start: -4,
    backgroundColor: "#FFF8A6",
    transform: [{ rotate: "45deg" }],
  },
});
