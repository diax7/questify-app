import { EXPEDITION as c } from "@questify/shared";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { Painted } from "#src/art/Painted.tsx";
import { Directed } from "#src/i18n/Directed.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";
import { GATE } from "#src/story/finish-view.ts";
import { wayUp, type WayUp } from "#src/story/rising.ts";
import type { Scene, SkyLight } from "#src/story/scene.ts";
import type { Hung } from "#src/story/sky.ts";

/** How far the light of a lantern reaches, in heights of it. */
const REACH = 4;
/** The light around what hangs in the middle, in heights of it. */
const HALO = 3.4;

/** How a part of the sky comes to its place. */
type Goes = Readonly<{
  /** How many points a unit of the painting is. */
  unit: number;
  /** It has been let go; without motion it is there at once. */
  up: boolean;
  /** Nobody has seen it come yet. Else it is there at once as well. */
  plays?: boolean | undefined;
  lasts: number;
}>;

/** Something on its way to its place in the sky. */
function OnTheWay({
  spot: { x, y, size },
  way,
  unit,
  up,
  plays = true,
  after = 0,
  lasts,
  children,
}: Goes & Readonly<{ spot: Hung; way: WayUp; after?: number; children: ReactNode }>) {
  const moves = useReduceMotion() === false && plays;
  const [value] = useState(() => new Animated.Value(up && !moves ? 1 : 0));
  useEffect(() => {
    if (!moves || !up) {
      value.setValue(up ? 1 : 0);
      return undefined;
    }
    const run = Animated.timing(value, {
      toValue: 1,
      duration: lasts,
      delay: beat.press + after,
      easing: ease.even,
      useNativeDriver: nativeDriver,
      isInteraction: false,
    });
    run.start();
    return () => run.stop();
  }, [moves, up, after, lasts, value]);
  const along = (stops: readonly number[], by = 1) =>
    value.interpolate({ inputRange: [...way.at], outputRange: stops.map((stop) => stop * by) });
  return (
    <Animated.View
      style={[
        s.placed,
        { left: (x - size / 2) * unit, top: (y - size / 2) * unit },
        { width: size * unit, height: size * unit, opacity: along(way.seen) },
        {
          transform: [
            { translateX: along(way.x, unit) },
            { translateY: along(way.y, unit) },
            { scale: along(way.scale) },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** One lit lantern on its way, in its own light. */
export const Rising = ({
  light: { spot, way, turn },
  shine,
  ...goes
}: Goes & Readonly<{ light: SkyLight; shine: number }>) => (
  <OnTheWay spot={spot} way={way} after={turn * beat.stagger} {...goes}>
    <Painted name="light-lantern" style={[s.light, { opacity: shine }]} />
    <Painted name="lantern-lit" mode="contain" style={s.fills} />
  </OnTheWay>
);

/**
 * The light that goes up from the gate to what hangs in the middle, the lanterns that leave it one after another for their
 * places, and the sparks of the way they went. It lies in `Finish`, and is the same picture in both languages.
 */
export function SkyLights({
  scene: { middle, lights, sparks },
  ...goes
}: Goes & Readonly<{ scene: Pick<Scene, "middle" | "lights" | "sparks"> }>) {
  const { unit, up, plays } = goes;
  const halo = useMemo(() => ({ ...middle, size: middle.size * HALO }), [middle]);
  const way = useMemo(() => wayUp(GATE, middle), [middle]);
  // Where many hang close together each of them is a little fainter.
  const shine = Math.max(0.38, 0.8 - 0.05 * lights.length);
  return (
    <Directed direction="ltr" style={StyleSheet.absoluteFill}>
      <OnTheWay spot={halo} way={way} unit={unit} up={up} plays={plays} lasts={beat.turn}>
        <Painted name="light-lantern" style={[s.fills, s.halo]} />
      </OnTheWay>
      <Enter when={up} rise={0}>
        {sparks.map(({ x, y, size }, index) => (
          <View
            key={index}
            style={[
              s.spark,
              { left: (x - size / 2) * unit, top: (y - size / 2) * unit },
              { width: size * unit, height: size * unit, borderRadius: (size * unit) / 2 },
            ]}
          />
        ))}
      </Enter>
      {lights.map((light, index) => (
        <Rising key={index} light={light} shine={shine} {...goes} />
      ))}
    </Directed>
  );
}

const s = StyleSheet.create({
  placed: { position: "absolute" },
  fills: { position: "absolute", width: "100%", height: "100%" },
  halo: { opacity: 0.62 },
  spark: { position: "absolute", backgroundColor: `${c.gleam}66` },
  light: {
    position: "absolute",
    left: `${(-(REACH - 1) / 2) * 100}%`,
    top: `${(-(REACH - 1) / 2) * 100}%`,
    width: `${REACH * 100}%`,
    height: `${REACH * 100}%`,
  },
});
