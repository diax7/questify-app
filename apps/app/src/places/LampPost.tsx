import { useEffect, useState, type RefObject } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";

/** The lamp post is drawn with its pole left of its middle and its lantern to the right of it; the pole stands on the line. */
const POST = 38;
const SHAPE = 157 / 300;
const POLE = 0.29;
const LANTERN = { x: 0.74, y: 0.34 } as const;
const GLOW = 64;

/** How warm the glass is, 0 to 1: it warms once, on the first look at the page (`seen`), and is simply lit after that. */
function useWarmth(seen: RefObject<boolean>): Animated.Value {
  const still = useReduceMotion();
  const [warmth] = useState(() => new Animated.Value(seen.current ? 1 : 0));
  useEffect(() => {
    if (still === undefined) return undefined;
    if (still || seen.current) {
      warmth.setValue(1);
      return undefined;
    }
    seen.current = true;
    const run = Animated.timing(warmth, {
      toValue: 1,
      // The post itself has arrived by then.
      delay: beat.arrive,
      duration: beat.arrive,
      easing: ease.out,
      useNativeDriver: nativeDriver,
      isInteraction: false,
    });
    run.start();
    return () => {
      run.stop();
      warmth.setValue(1);
    };
  }, [still, seen, warmth]);
  return warmth;
}

/** Its light: soft around the lantern, and the flame behind the glass. */
function Light({ seen, side }: Readonly<{ seen: RefObject<boolean>; side: number }>) {
  const opacity = useWarmth(seen);
  const translateX = side * (LANTERN.x - 0.5) * POST;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity }]}>
      <View style={[s.glow, { transform: [{ translateX }] }]}>
        <Art name="light-lantern" size={GLOW} />
      </View>
      <Art name="post-lit" size={POST} aspect={SHAPE} style={{ transform: [{ scaleX: side }] }} />
    </Animated.View>
  );
}

/** The lamp post of this moment. Its lantern hangs on the side of the words, so it is drawn the other way round in Arabic. */
export function LampPost({ lit, seen }: Readonly<{ lit: boolean; seen: RefObject<boolean> }>) {
  const { rtl } = useI18n();
  const side = rtl ? -1 : 1;
  return (
    <View style={[s.post, { transform: [{ translateX: side * (0.5 - POLE) * POST }] }]}>
      <Art name="post-unlit" size={POST} aspect={SHAPE} style={{ transform: [{ scaleX: side }] }} />
      {lit ? <Light seen={seen} side={side} /> : null}
    </View>
  );
}

const s = StyleSheet.create({
  post: { width: POST, height: POST / SHAPE },
  glow: {
    position: "absolute",
    width: GLOW,
    height: GLOW,
    start: (POST - GLOW) / 2,
    top: (LANTERN.y * POST) / SHAPE - GLOW / 2,
  },
});
