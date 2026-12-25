import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, View } from "react-native";
import * as Haptics from "#src/platform/haptics.ts";
import { sounds } from "#src/platform/sound.ts";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";

/** How it begins: out of nowhere after a breath, or held over its place from the first frame. */
const ENTRY = {
  falls: { from: 1.9, turned: "-16deg", delay: beat.press, seen: [0, 1, 1] },
  held: { from: 1.4, turned: "-12deg", delay: 0, seen: [1, 1, 1] },
};

/**
 * A seal pressed onto the page: it drops from above, turns straight, lands with a tap of the phone, and a ring of light
 * leaves it. `onLand` runs at the impact, or at once without motion, so what follows (coins, the count) always happens.
 */
export function Stamp({
  size,
  ring,
  quiet = false,
  held = false,
  onLand,
  children,
}: Readonly<{
  size: number;
  ring: string;
  /** Without its sound and the tap of the phone: for a picture that only shows how it goes, where nothing was won. */
  quiet?: boolean;
  /** It is there from the very first frame, for a page that is about nothing else. */
  held?: boolean;
  onLand?: (() => void) | undefined;
  children: ReactNode;
}>) {
  const reduce = useReduceMotion();
  const [fall] = useState(() => new Animated.Value(reduce === false ? 0 : 1));
  const [wave] = useState(() => new Animated.Value(reduce === false ? 0 : 1));
  const landed = useRef(false);
  const land = useRef(onLand);
  land.current = onLand;
  const mute = useRef(quiet);
  mute.current = quiet;
  const { from, turned, delay, seen } = ENTRY[held ? "held" : "falls"];
  useEffect(() => {
    if (reduce === undefined || landed.current) {
      return;
    }
    const impact = () => {
      if (landed.current) {
        return;
      }
      landed.current = true;
      if (!mute.current) {
        sounds.cue("win");
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
          () => undefined,
        );
      }
      land.current?.();
    };
    if (reduce) {
      fall.setValue(1);
      wave.setValue(1);
      impact();
      return;
    }
    const drop = Animated.timing(fall, {
      toValue: 1,
      duration: beat.stamp,
      delay,
      easing: ease.in,
      useNativeDriver: nativeDriver,
    });
    const ripple = Animated.timing(wave, {
      toValue: 1,
      duration: beat.reveal,
      easing: ease.out,
      useNativeDriver: nativeDriver,
      isInteraction: false,
    });
    drop.start(({ finished }) => {
      if (finished) {
        impact();
        ripple.start();
      }
    });
    return () => {
      drop.stop();
      ripple.stop();
    };
  }, [reduce, fall, wave, delay]);
  const seal = {
    opacity: fall.interpolate({ inputRange: [0, 0.35, 1], outputRange: seen }),
    transform: [
      { scale: fall.interpolate({ inputRange: [0, 1], outputRange: [from, 1] }) },
      { rotate: fall.interpolate({ inputRange: [0, 1], outputRange: [turned, "0deg"] }) },
    ],
  };
  return (
    <View style={{ alignItems: "center", justifyContent: "center" }}>
      <Animated.View
        pointerEvents="none"
        style={{
          position: "absolute",
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: 3,
          borderColor: ring,
          opacity: wave.interpolate({ inputRange: [0, 0.08, 1], outputRange: [0, 0.8, 0] }),
          transform: [
            { scale: wave.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.75] }) },
          ],
        }}
      />
      <Animated.View style={seal}>{children}</Animated.View>
    </View>
  );
}
