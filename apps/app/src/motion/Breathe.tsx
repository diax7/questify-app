import { useEffect, useState, type ReactNode } from "react";
import { Animated, type StyleProp, type ViewStyle } from "react-native";
import { useInFront, useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";

/**
 * A value that swings between 0 and 1 for as long as `active` holds and motion is allowed; 0 otherwise. While another page is
 * in front it stands where it was, and goes on from there.
 */
export function useSwing(active: boolean, duration: number = beat.breathe): Animated.Value {
  const moves = useReduceMotion() === false && active;
  const inFront = useInFront();
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!moves) value.setValue(0);
    if (!moves || !inFront) return undefined;
    const half = (toValue: number) =>
      Animated.timing(value, {
        toValue,
        duration,
        easing: ease.inOut,
        useNativeDriver: nativeDriver,
        isInteraction: false,
      });
    const swing = Animated.sequence([half(1), half(0)]);
    // It ends where it began, so nothing has to be put back; that would be a jump after a rest.
    const loop = Animated.loop(swing, { resetBeforeIteration: false });
    loop.start();
    return () => loop.stop();
  }, [moves, inFront, duration, value]);
  return value;
}

/**
 * The one thing on a screen that is alive: the next step (`grow`) or a picture that floats (`lift`). At most one per
 * screen, and never something a person is reading.
 */
export function Breathe({
  active = true,
  grow = 0.03,
  lift = 0,
  style,
  children,
}: Readonly<{
  active?: boolean;
  grow?: number;
  lift?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}>) {
  const swing = useSwing(active);
  const scale = swing.interpolate({ inputRange: [0, 1], outputRange: [1, 1 + grow] });
  const translateY = swing.interpolate({ inputRange: [0, 1], outputRange: [0, -lift] });
  return (
    <Animated.View style={[style, { transform: [{ translateY }, { scale }] }]}>
      {children}
    </Animated.View>
  );
}

/** How far the light reaches beyond a box that has corners, and how round it is there. */
const AROUND = 9;

/**
 * A soft ring of light behind the thing that breathes; without a `size` it follows the box it is placed in, such as a
 * plate that is as wide as its words. Decorative; place it before the thing, in the same box.
 */
export function Halo({
  active = true,
  size,
  color,
}: Readonly<{ active?: boolean; size?: number; color: string }>) {
  const swing = useSwing(active);
  const grown = size === undefined ? [0.98, 1.05] : [0.92, 1.12];
  const scale = swing.interpolate({ inputRange: [0, 1], outputRange: grown });
  const opacity = swing.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0.16] });
  const box =
    size === undefined
      ? { top: -AROUND, bottom: -AROUND, start: -AROUND, end: -AROUND, borderRadius: AROUND * 2 }
      : { width: size, height: size, borderRadius: size / 2 };
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        { position: "absolute", backgroundColor: color, opacity, transform: [{ scale }] },
        box,
      ]}
    />
  );
}
