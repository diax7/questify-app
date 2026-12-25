import { useEffect, useRef, useState, type ReactNode } from "react";
import type { TextVariant } from "@questify/shared";
import { Animated, type TextStyle } from "react-native";
import { ART, type ArtName } from "#src/art/registry.ts";
import { AppText } from "#src/components/AppText.tsx";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";

/**
 * A number that counts up or down to each new value it is given (FR-403), from the value it shows; it first appears at
 * its value, with no count. Without motion it shows each value at once. The caller formats the text, so digits stay
 * Western in both languages; a screen for another event mounts a new one (`key`).
 */
export function CountingNumber({
  value,
  format,
  variant,
  style,
}: Readonly<{
  value: number;
  format: (shown: number) => string;
  variant?: TextVariant;
  style?: TextStyle;
}>) {
  const reduce = useReduceMotion();
  const [shown, setShown] = useState(value);
  const shownRef = useRef(value);
  const animated = useRef(new Animated.Value(value)).current;
  useEffect(() => {
    const listener = animated.addListener(({ value: now }) => {
      shownRef.current = Math.round(now);
      setShown(shownRef.current);
    });
    return () => animated.removeListener(listener);
  }, [animated]);
  useEffect(() => {
    if (reduce !== false || shownRef.current === value) {
      animated.setValue(value);
      return;
    }
    animated.setValue(shownRef.current);
    const run = Animated.timing(animated, {
      toValue: value,
      duration: beat.count,
      easing: ease.out,
      useNativeDriver: false,
    });
    run.start();
    return () => run.stop();
  }, [value, reduce, animated]);
  return (
    <AppText style={style} variant={variant ?? "body"}>
      {format(shown)}
    </AppText>
  );
}

/**
 * A coin that turns while the server checks something (FR-406); still, facing front, without motion. `art` is the
 * event's own coin where points are what it waits for (`CURRENCY_ART`).
 */
export function SpinningCoin({
  size = 72,
  art = "coin-classic",
}: Readonly<{ size?: number; art?: ArtName }>) {
  const reduce = useReduceMotion();
  const turn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce !== false) {
      turn.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(turn, {
        toValue: 1,
        duration: beat.turn,
        easing: ease.even,
        useNativeDriver: nativeDriver,
      }),
    );
    loop.start();
    return () => {
      loop.stop();
      turn.setValue(0);
    };
  }, [reduce, turn]);
  const rotateY = turn.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  return (
    <Animated.Image
      accessible={false}
      importantForAccessibility="no"
      source={ART[art]}
      resizeMode="contain"
      style={{ width: size, height: size, alignSelf: "center", transform: [{ rotateY }] }}
    />
  );
}

/** A celebration that grows in once (FR-406, FR-407); it simply appears without motion. */
export function PopIn({ children }: Readonly<{ children: ReactNode }>) {
  const reduce = useReduceMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const played = useRef(false);
  useEffect(() => {
    if (reduce !== false || played.current) {
      return;
    }
    played.current = true;
    scale.setValue(0.6);
    Animated.spring(scale, { toValue: 1, friction: 5, useNativeDriver: nativeDriver }).start();
  }, [reduce, scale]);
  return <Animated.View style={{ transform: [{ scale }], gap: 12 }}>{children}</Animated.View>;
}
