import { Fragment, useEffect, useRef, useState } from "react";
import { Animated, Image, StyleSheet, View } from "react-native";
import { ART } from "#src/art/registry.ts";
import { heightOf, type Stage } from "#src/event/stage.ts";
import { DAY, ROAD, SQUARE, STEPS, type Lantern, type Light } from "#src/event/town-light.ts";
import { Directed } from "#src/i18n/Directed.tsx";
import { useReduceMotion } from "#src/motion/settings.ts";
import { RisingSparks } from "#src/motion/RisingSparks.tsx";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";

/** What shows for a moment while a picture is still being read. */
const SKY = { day: "#F7D5B5", night: "#061009" } as const;
const PICTURES = {
  tall: { day: ART["town-tall"], night: ART["town-tall-night"], lanterns: ROAD },
  wide: { day: ART["town-day"], night: ART["town-night"], lanterns: SQUARE },
} as const;
/** The sky goes on above the picture, for a phone that lets a page be pulled past its top. */
const PULL = 500;

/** What each event's town last looked like in this session, so coming back shows what changed and nothing else. */
const seen = new Map<string, Light>();

/** The town as it was last seen, or by day when it has not been. */
export const lastLight = (eventId: string): Light => seen.get(eventId) ?? DAY;

/** Night falls, and new lanterns catch light one after another; both jump to the end without motion. */
function useNightfall(eventId: string, light: Light | undefined, from: Light | undefined) {
  const moves = useReduceMotion() === false;
  const [start] = useState(() => from ?? lastLight(eventId));
  const [night] = useState(() => new Animated.Value(start.night));
  const [flames] = useState(() =>
    Array.from({ length: STEPS }, (_, index) => new Animated.Value(index < start.lit ? 1 : 0)),
  );
  const { lit, night: dark } = light ?? start;
  const known = light !== undefined;
  useEffect(() => {
    if (!known) return;
    seen.set(eventId, { lit, night: dark });
    const goals = flames.map((_, index) => (index < lit ? 1 : 0));
    if (!moves) {
      night.setValue(dark);
      flames.forEach((flame, index) => flame.setValue(goals[index] ?? 0));
      return;
    }
    const run = Animated.parallel([
      Animated.timing(night, {
        toValue: dark,
        duration: beat.dusk,
        easing: ease.inOut,
        useNativeDriver: nativeDriver,
        isInteraction: false,
      }),
      Animated.stagger(
        beat.stamp,
        flames.map((flame, index) =>
          Animated.timing(flame, {
            toValue: goals[index] ?? 0,
            duration: beat.reveal,
            easing: ease.settle,
            useNativeDriver: nativeDriver,
            isInteraction: false,
          }),
        ),
      ),
    ]);
    run.start();
    return () => run.stop();
  }, [eventId, known, lit, dark, moves, night, flames]);
  return { night, flames, moves, dark: dark > 0 };
}

/** A slow swing between 0 and 1 for flames and sparks, or a still 1. */
function useFlicker(moves: boolean) {
  const swing = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!moves) {
      swing.setValue(1);
      return;
    }
    const half = (toValue: number) =>
      Animated.timing(swing, {
        toValue,
        duration: beat.breathe,
        easing: ease.inOut,
        useNativeDriver: nativeDriver,
        isInteraction: false,
      });
    const loop = Animated.loop(Animated.sequence([half(0), half(1)]));
    loop.start();
    return () => loop.stop();
  }, [moves, swing]);
  return swing;
}

function Glow({
  lantern,
  width,
  height,
  flame,
  swing,
  odd,
}: Readonly<{
  lantern: Lantern;
  width: number;
  height: number;
  flame: Animated.Value;
  swing: Animated.Value;
  odd: boolean;
}>) {
  const size = lantern.reach * width;
  const breath = swing.interpolate({
    inputRange: [0, 1],
    outputRange: odd ? [0.84, 1] : [1, 0.88],
  });
  return (
    <Animated.Image
      source={ART["light-lantern"]}
      accessible={false}
      importantForAccessibility="no"
      style={{
        position: "absolute",
        width: size,
        height: size,
        left: lantern.x * width - size / 2,
        top: lantern.y * height - size / 2,
        opacity: Animated.multiply(flame, breath),
        transform: [{ scale: flame.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }) }],
      }}
    />
  );
}

/** The night picture shows every lantern burning; a soft shade puts out the ones that wait. */
function Shade({
  lantern,
  width,
  height,
  flame,
  night,
}: Readonly<{
  lantern: Lantern;
  width: number;
  height: number;
  flame: Animated.Value;
  night: Animated.Value;
}>) {
  const size = lantern.reach * width * 0.62;
  const waits = flame.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  return (
    <Animated.Image
      source={ART["light-out"]}
      accessible={false}
      importantForAccessibility="no"
      style={{
        position: "absolute",
        width: size,
        height: size,
        left: lantern.x * width - size / 2,
        top: lantern.y * height - size / 2,
        opacity: Animated.multiply(waits, night),
      }}
    />
  );
}

type TownProps = Readonly<{
  eventId: string;
  stage: Stage;
  /** Undefined while it is on its way: the town stands there as it was last seen. */
  light: Light | undefined;
  /** The light it appears in, instead of the one it was last seen in. */
  from?: Light | undefined;
}>;

/** The painting by day, the one by night over it, and the lanterns with their light. `above` is the sky past the top. */
function Scene({ eventId, stage, light, from, above }: TownProps & Readonly<{ above: number }>) {
  const picture = PICTURES[stage.shape];
  const tall = stage.shape === "tall";
  const { width, top } = stage;
  const height = heightOf(stage.shape, width);
  const { night, flames, moves, dark } = useNightfall(eventId, light, from);
  const swing = useFlicker(moves);
  const place = { position: "absolute", top: top + above, left: 0, width, height } as const;
  // The picture's own top line, drawn out, so the sky goes on behind the header without a seam.
  const heaven = { position: "absolute", top: 0, left: 0, width, height: top + above + 1 } as const;
  return (
    // Ends inside the paper: as the town slides by half points, its dark lower edge would show as a thin line.
    <View aria-hidden style={[StyleSheet.absoluteFill, s.scene, tall ? s.underPaper : null]}>
      {tall ? <Image source={ART["sky-day"]} resizeMode="stretch" style={heaven} /> : null}
      <Image source={picture.day} style={place} />
      {/* As one picture: without this Android gives each layer in it the opacity by itself, so a dusk gets as dark as an
          evening, with a line across the sky where two of them meet. */}
      <Animated.View
        needsOffscreenAlphaCompositing
        style={[StyleSheet.absoluteFill, { backgroundColor: SKY.night, opacity: night }]}
      >
        {tall ? <Image source={ART["sky-night"]} resizeMode="stretch" style={heaven} /> : null}
        <Image source={picture.night} style={place} />
      </Animated.View>
      <View style={place}>
        {picture.lanterns.map((lantern, index) => {
          const flame = flames[lantern.step - 1];
          if (flame === undefined) return null;
          const spot = { lantern, width, height, flame };
          return (
            <Fragment key={index}>
              <Shade {...spot} night={night} />
              <Glow {...spot} swing={swing} odd={index % 2 === 1} />
            </Fragment>
          );
        })}
        {moves && dark ? <RisingSparks width={width} height={height} night={night} /> : null}
      </View>
    </View>
  );
}

/**
 * The town of the event, lit by the quests a player finished (ADR-844). The picture for phones ends in paper, so cards go
 * on below it. Decorative: the numbers beside it say the same. The picture is the same in both languages, so its lights are
 * placed from its real left edge.
 */
export function Town(props: TownProps) {
  const { shape, width, height } = props.stage;
  const tall = shape === "tall";
  const above = tall ? PULL : 0;
  return (
    <Directed
      direction="ltr"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[s.box, { width, height: height + above, marginTop: -above }, tall ? null : s.framed]}
    >
      <Scene {...props} above={above} />
      {tall ? (
        <Image source={ART["paper-fade"]} resizeMode="stretch" style={[s.fade, { width }]} />
      ) : null}
    </Directed>
  );
}

const s = StyleSheet.create({
  box: { overflow: "hidden" },
  scene: { backgroundColor: SKY.day, overflow: "hidden" },
  underPaper: { bottom: 2 },
  framed: { borderRadius: 28 },
  fade: { position: "absolute", bottom: 0, left: 0, height: 210 },
});
