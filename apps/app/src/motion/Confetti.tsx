import { EXPEDITION as c } from "@questify/shared";
import { useEffect, useState } from "react";
import { Animated, StyleSheet, useWindowDimensions } from "react-native";
import { Directed } from "#src/i18n/Directed.tsx";
import { paperWay, scatter } from "#src/motion/plan.ts";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";

const COLORS = [c.gold, c.gleam, c.pine, c.edge, c.cream, c.brassInk] as const;
const PIECES = Array.from({ length: 26 }, (_, index) => ({
  key: index,
  side: scatter(index, 1),
  delay: scatter(index, 2) * 0.32,
  sway: scatter(index, 3) - 0.5,
  turns: 1 + Math.round(scatter(index, 4) * 3),
  wide: 6 + Math.round(scatter(index, 5) * 6),
  tall: 9 + Math.round(scatter(index, 6) * 8),
  color: COLORS[index % COLORS.length] ?? c.gold,
}));

/**
 * Paper in the event's colours falling once over the whole screen: a big win only (a rank prize, the goal, the end of an
 * event). It takes no touches, is silent to a screen reader, draws nothing without motion and removes itself. `around` is
 * how far down something stands in the middle that it must not cross: it falls at both sides, and drifts in under that.
 */
export function Confetti({
  cue,
  around,
}: Readonly<{ cue: string | number | undefined; around?: number }>) {
  const { width, height } = useWindowDimensions();
  const falls = height + 40;
  const moves = useReduceMotion() === false;
  const [fall] = useState(() => new Animated.Value(0));
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!moves || cue === undefined) {
      setShown(false);
      return;
    }
    fall.setValue(0);
    setShown(true);
    const run = Animated.timing(fall, {
      toValue: 1,
      duration: beat.fall,
      easing: ease.even,
      useNativeDriver: nativeDriver,
      isInteraction: false,
    });
    run.start(({ finished }) => finished && setShown(false));
    return () => run.stop();
  }, [cue, moves, fall]);
  if (!shown) {
    return null;
  }
  return (
    <Directed
      direction="ltr"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}
    >
      {PIECES.map((piece) => {
        const span = [piece.delay, 1];
        const { side, at, drift } = paperWay(piece, around === undefined ? null : around / falls);
        return (
          <Animated.View
            key={piece.key}
            style={{
              position: "absolute",
              top: -24,
              left: `${Math.round(side * 100)}%`,
              width: piece.wide,
              height: piece.tall,
              borderRadius: 2,
              backgroundColor: piece.color,
              opacity: fall.interpolate({ inputRange: [0, 0.82, 1], outputRange: [1, 1, 0] }),
              transform: [
                {
                  translateY: fall.interpolate({
                    inputRange: span,
                    outputRange: [0, falls],
                    extrapolate: "clamp",
                  }),
                },
                {
                  translateX: fall.interpolate({
                    inputRange: at,
                    outputRange: drift.map((far) => far * width),
                    extrapolate: "clamp",
                  }),
                },
                {
                  rotate: fall.interpolate({
                    inputRange: [0, 1],
                    outputRange: ["0deg", `${piece.turns * 180}deg`],
                  }),
                },
              ],
            }}
          />
        );
      })}
    </Directed>
  );
}
