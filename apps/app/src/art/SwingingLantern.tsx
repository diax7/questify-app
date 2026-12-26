import { useEffect, useState } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { Directed } from "#src/i18n/Directed.tsx";
import { useInFront, useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";
import { turningPoint } from "#src/motion/turning-point.ts";

/** One swing to and fro as shares of its time, and how far the lantern hangs to the side at each. */
const PARTS = Array.from({ length: 25 }, (_, index) => index / 24);
const SWAY = PARTS.map((part) => `${(7 * Math.sin(2 * Math.PI * part)).toFixed(2)}deg`);

/** The turn of something that hangs. It starts from rest, and the phone plays it by itself. */
function useSway(active: boolean) {
  const inFront = useInFront();
  const moves = useReduceMotion() === false && active && inFront;
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!moves) {
      value.setValue(0);
      return;
    }
    const once = Animated.timing(value, {
      toValue: 1,
      duration: 2 * beat.breathe,
      easing: ease.even,
      useNativeDriver: nativeDriver,
      isInteraction: false,
    });
    const run = Animated.loop(once);
    run.start();
    return () => {
      run.stop();
      value.setValue(0);
    };
  }, [moves, value]);
  return value.interpolate({ inputRange: PARTS, outputRange: SWAY });
}

/** The picture of the fennec with a lantern in its paw, 421 by 560, as it lies in a square box. */
const PICTURE = { width: 421 / 560, start: (1 - 421 / 560) / 2 };
type Window = readonly [x: number, y: number, right: number, bottom: number];

/**
 * Windows on that picture, as shares of its width and height: the fennec without the lantern, and the lantern under the
 * paw. Two that meet share a hair's breadth, so no line shows between them.
 */
const BODY: readonly Window[] = [
  [0, 0, 1, 0.436],
  [0.212, 0.43, 1, 0.505],
  [0.27, 0.5, 1, 0.69],
  [0, 0.685, 1, 1],
];
const LANTERN: readonly Window[] = [
  [0, 0.43, 0.212, 0.505],
  [0, 0.5, 0.27, 0.69],
];
/** Where the paw holds the ring. */
const GRIP = { x: 0.15, y: 0.38 };

function Seen({ window, size }: Readonly<{ window: Window; size: number }>) {
  const [x, y, right, bottom] = window;
  const across = (share: number) => size * (PICTURE.start + PICTURE.width * share);
  const [left, top] = [across(x), size * y];
  return (
    <View
      style={[s.window, { left, top, width: across(right) - left, height: size * bottom - top }]}
    >
      <Art name="guide-lantern" size={size} style={[s.picture, { left: -left, top: -top }]} />
    </View>
  );
}

/** The fennec with its lantern, which swings a little from the paw, as what is carried does. */
export function SwingingLantern({ size, active }: Readonly<{ size: number; active: boolean }>) {
  const rotate = useSway(active);
  const grip = turningPoint(size * (PICTURE.start + PICTURE.width * GRIP.x), size * GRIP.y);
  return (
    <Directed direction="ltr" style={{ width: size, height: size }}>
      {BODY.map((window) => (
        <Seen key={window.join()} window={window} size={size} />
      ))}
      <Animated.View
        style={[StyleSheet.absoluteFill, { transformOrigin: grip, transform: [{ rotate }] }]}
      >
        {LANTERN.map((window) => (
          <Seen key={window.join()} window={window} size={size} />
        ))}
      </Animated.View>
    </Directed>
  );
}

const s = StyleSheet.create({
  window: { position: "absolute", overflow: "hidden" },
  picture: { position: "absolute" },
});
