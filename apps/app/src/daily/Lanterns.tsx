import { EXPEDITION as c } from "@questify/shared";
import { useEffect, useState } from "react";
import { Animated, StyleSheet, View, useWindowDimensions } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { ART } from "#src/art/registry.ts";
import { AppText } from "#src/components/AppText.tsx";
import { PAGE } from "#src/event/stage.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { useSwing } from "#src/motion/Breathe.tsx";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";

/** Width over height of the lantern's picture. */
const ASPECT = 165 / 288;
/** How far its light reaches, as a share of its width. */
const REACH = 3.6;
/** The lanterns as small as they get, and how much nearer they hang at the end and on a tall phone. */
const WIDTH = 36;
const LARGE = 1.75;
const ROPES = [16, 26, 16] as const;
/** So much of a rope lies behind the ring it ends at. */
const BEHIND = 4;
/** The air between two lanterns, and the line of words under one of them. */
const APART = 30;
const UNDER = 6;
const LINE = 21;
const PLACE = 96;
/** What lies over a lantern that stayed dark. */
const SOOT = "#0A0F0B";
const LOWEST = Math.max(...ROPES) + WIDTH / ASPECT + 8;

const ropeOf = (index: number): number => ROPES[index % ROPES.length] ?? ROPES[0];

/** The wood they hang from stands out of them at both ends. */
const OUT = 16;

/**
 * How near they hang: over a question as near as the phone's height leaves room for, at the end as near as its width does,
 * with both ends of the wood on the page.
 */
function nearFor({ width, height }: Readonly<{ width: number; height: number }>, count: number) {
  const wood = WIDTH * count + APART * (count - 1) + OUT * 2;
  const end = Math.min(LARGE, (width - PAGE * 2) / wood);
  return { near: Math.min(end, height < 620 ? 1 : height < 740 ? 1.35 : LARGE), end };
}

/** What an answer made of its lantern: still to come, right and lit, or not right and dark. */
export type Flame = "waits" | "lit" | "dark";

/** Goes to 1 when `on` turns true; what was so from the beginning is so at once. */
function useCatch(on: boolean, duration: number): Animated.Value {
  const moves = useReduceMotion() === false;
  const [value] = useState(() => new Animated.Value(on ? 1 : 0));
  useEffect(() => {
    if (!moves) {
      value.setValue(on ? 1 : 0);
      return;
    }
    const run = Animated.timing(value, {
      toValue: on ? 1 : 0,
      duration,
      easing: ease.out,
      useNativeDriver: nativeDriver,
      isInteraction: false,
    });
    run.start();
    return () => run.stop();
  }, [on, moves, duration, value]);
  return value;
}

/** One lantern on its rope. It swings as it catches light, and the one of the open question sways a little. */
function Lantern({ flame, now, rope }: Readonly<{ flame: Flame; now: boolean; rope: number }>) {
  const light = useCatch(flame === "lit", beat.reveal);
  const gone = useCatch(flame === "dark", beat.reveal);
  const sway = useSwing(now && flame === "waits");
  const swings = {
    transform: [
      {
        rotate: light.interpolate({
          inputRange: [0, 0.3, 0.65, 1],
          outputRange: ["0deg", "-8deg", "5deg", "0deg"],
        }),
      },
      { rotate: sway.interpolate({ inputRange: [0, 1], outputRange: ["-2deg", "3deg"] }) },
    ],
  };
  const glow = WIDTH * REACH;
  return (
    <Animated.View style={[s.hang, swings]}>
      <View style={[s.rope, { height: rope + BEHIND }]} />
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
            start: (WIDTH - glow) / 2,
            top: (WIDTH / ASPECT) * 0.62 - glow / 2,
            opacity: light,
            transform: [
              { scale: light.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) },
            ],
          }}
        />
        <Art name="lantern-unlit" size={WIDTH} aspect={ASPECT} />
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: light }]}>
          <Art name="lantern-lit" size={WIDTH} aspect={ASPECT} />
        </Animated.View>
        <Animated.Image
          accessible={false}
          importantForAccessibility="no"
          source={ART["lantern-unlit"]}
          fadeDuration={0}
          resizeMode="contain"
          tintColor={SOOT}
          style={[
            s.soot,
            { opacity: gone.interpolate({ inputRange: [0, 1], outputRange: [0, 0.62] }) },
          ]}
        />
      </View>
    </Animated.View>
  );
}

/** Which question this is, right under its lantern: "1 of 3". */
function Place({ at, of, near }: Readonly<{ at: number; of: number; near: number }>) {
  const { t } = useI18n();
  return (
    <View
      style={[
        s.place,
        {
          top: (ropeOf(at) + WIDTH / ASPECT) * near + UNDER,
          marginStart: (at - (of - 1) / 2) * (WIDTH + APART) * near - PLACE / 2,
        },
      ]}
    >
      <AppText variant="label" maxFontSizeMultiplier={1.2} style={s.number}>
        {t("me.of", { done: at + 1, total: of })}
      </AppText>
    </View>
  );
}

/**
 * The challenge as it stands: a lantern for each question, hung in the sky over it, and which of them is on the page. A
 * right answer lights its own and any other leaves it dark, so at the end, when they have come as near as they get, they
 * are the score. A screen reader hears `label`.
 */
export function Lanterns({
  flames,
  now,
  over = false,
  label,
}: Readonly<{
  flames: readonly Flame[];
  /** The place of the question on the page; null when there is none. */
  now: number | null;
  /** The last answer has been looked at. */
  over?: boolean;
  label: string;
}>) {
  const { near, end } = nearFor(useWindowDimensions(), flames.length);
  const closer = useCatch(over, beat.turn);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      style={{ height: over ? LOWEST * end : LOWEST * near + UNDER + LINE }}
    >
      <Animated.View
        style={[
          s.beam,
          {
            transformOrigin: "50% 0%",
            transform: [
              { scale: closer.interpolate({ inputRange: [0, 1], outputRange: [near, end] }) },
            ],
          },
        ]}
      >
        <View style={s.wood} />
        <View style={s.row}>
          {flames.map((flame, index) => (
            <Lantern key={index} flame={flame} now={index === now} rope={ropeOf(index)} />
          ))}
        </View>
      </Animated.View>
      {now === null ? null : <Place at={now} of={flames.length} near={near} />}
    </View>
  );
}

const s = StyleSheet.create({
  beam: { alignSelf: "center" },
  wood: {
    height: 5,
    marginHorizontal: -OUT,
    borderRadius: 3,
    backgroundColor: c.leather,
    boxShadow: "inset 0 1px 0 #FFE7AE59, 0 2px 4px #00000066",
  },
  row: { flexDirection: "row", gap: APART },
  hang: { alignItems: "center", transformOrigin: "50% 0%" },
  soot: { position: "absolute", top: 0, start: 0, width: WIDTH, height: WIDTH / ASPECT },
  rope: { width: 1.5, marginBottom: -BEHIND, backgroundColor: c.edge, opacity: 0.7 },
  place: { position: "absolute", start: "50%", width: PLACE, alignItems: "center" },
  number: { fontSize: 14, lineHeight: LINE },
});
