import { EXPEDITION as c } from "@questify/shared";
import { useEffect, useState } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Art } from "#src/art/Art.tsx";
import { ART } from "#src/art/registry.ts";
import {
  FRAME,
  LANTERN_ASPECT,
  lanternsIn,
  type Hung,
  type SceneRoom,
} from "#src/components/arrival-room.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { useSwing } from "#src/motion/Breathe.tsx";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";

/** How far the light of a lantern reaches, as a share of its width. */
const REACH = 3.4;

/** From dark to lit when a person comes to its step. One of a step they have left behind is simply lit. */
function useFlame(lit: boolean, now: boolean): Animated.Value {
  const moves = useReduceMotion() === false;
  const [flame] = useState(() => new Animated.Value(lit && !now ? 1 : 0));
  useEffect(() => {
    if (!moves) {
      flame.setValue(lit ? 1 : 0);
      return;
    }
    const run = Animated.timing(flame, {
      toValue: lit ? 1 : 0,
      duration: beat.reveal,
      easing: ease.out,
      useNativeDriver: nativeDriver,
      isInteraction: false,
    });
    run.start();
    return () => run.stop();
  }, [lit, moves, flame]);
  return flame;
}

/** One lantern on its rope. It swings once when it catches light; the one of this step goes on swaying a little. */
function Lantern({
  lit,
  now,
  hung: { rope, width },
}: Readonly<{ lit: boolean; now: boolean; hung: Hung }>) {
  const flame = useFlame(lit, now);
  const sway = useSwing(now);
  const caught = flame.interpolate({
    inputRange: [0, 0.3, 0.65, 1],
    outputRange: ["0deg", "-7deg", "4deg", "0deg"],
  });
  const swayed = sway.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "3deg"] });
  const grows = flame.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] });
  const glow = width * REACH;
  return (
    <Animated.View style={[s.hang, { transform: [{ rotate: caught }, { rotate: swayed }] }]}>
      <View style={[s.rope, { height: rope, width: Math.max(1.5, width / 26) }]} />
      <View>
        <Animated.Image
          accessible={false}
          importantForAccessibility="no"
          source={ART["light-lantern"]}
          fadeDuration={0}
          style={{
            position: "absolute",
            width: glow,
            height: glow,
            start: (width - glow) / 2,
            top: (width / LANTERN_ASPECT) * 0.62 - glow / 2,
            opacity: flame,
            transform: [{ scale: grows }],
          }}
        />
        <Art name="lantern-unlit" size={width} aspect={LANTERN_ASPECT} />
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: flame }]}>
          <Art name="lantern-lit" size={width} aspect={LANTERN_ASPECT} />
        </Animated.View>
      </View>
    </Animated.View>
  );
}

/**
 * How far the way in is: one lantern for each step, hung before the picture, that catches light when a person comes to
 * its step. While they type the picture makes room, and the lanterns are drawn up over the words with it: `open` goes
 * from 0 there to 1. A screen reader hears "2 of 3".
 */
export function StepLights({
  at,
  of,
  room,
  open,
}: Readonly<{ at: number; of: number; room: SceneRoom; open: Animated.Value }>) {
  const { t, rtl } = useI18n();
  const { top } = useSafeAreaInsets();
  const between = (from: number, to: number) =>
    open.interpolate({ inputRange: [0, 1], outputRange: [from, to] });
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t("onboarding.progress", { current: at, total: of })}
      pointerEvents="none"
      style={room.wide ? s.framed : StyleSheet.absoluteFill}
    >
      {lanternsIn(room, top, of).map(({ large, small }, index) => {
        const scale = small.width / large.width;
        const drawn = (small.x - large.x) * (rtl ? -1 : 1);
        return (
          <Animated.View
            key={index}
            style={[
              s.place,
              {
                width: large.width,
                start: large.x - large.width / 2,
                transform: [
                  { translateX: between(drawn, 0) },
                  { translateY: between(small.rope - large.rope * scale, 0) },
                  { scale: between(scale, 1) },
                ],
              },
            ]}
          >
            <Lantern lit={index < at} now={index === at - 1} hung={large} />
          </Animated.View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  framed: {
    position: "absolute",
    top: FRAME,
    bottom: FRAME,
    start: FRAME,
    end: FRAME,
    borderRadius: 28,
    overflow: "hidden",
  },
  place: { position: "absolute", top: 0, transformOrigin: "50% 0%" },
  hang: { alignItems: "center", transformOrigin: "50% 0%" },
  rope: { backgroundColor: c.leather, opacity: 0.6 },
});
