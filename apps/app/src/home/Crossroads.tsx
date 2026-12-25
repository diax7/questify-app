import { useCallback, useEffect, useState } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { ART } from "#src/art/registry.ts";
import { GATE, type Road } from "#src/home/road.ts";
import type { Sky } from "#src/home/sky.ts";
import type { Pan } from "#src/home/use-pan.ts";
import { Directed } from "#src/i18n/Directed.tsx";
import { useSwing } from "#src/motion/Breathe.tsx";
import { useReduceMotion } from "#src/motion/settings.ts";
import { RisingSparks } from "#src/motion/RisingSparks.tsx";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";
import { usePresence } from "#src/motion/use-presence.ts";

const PICTURES = {
  night: ART["road-night"],
  dusk: ART["road-dusk"],
  day: ART["road-day"],
} as const satisfies Record<Sky, number>;
/** The one colour each painting ends in: the page goes on in it. */
export const GROUND = {
  night: "#3A2411",
  dusk: "#7A4A22",
  day: "#F0DDB8",
} as const satisfies Record<Sky, string>;
/** The colour each painting's sky begins with, for a page that is pulled past its top. */
export const HEAVEN = {
  night: "#020C07",
  dusk: "#03120A",
  day: "#FBEBD0",
} as const satisfies Record<Sky, string>;
const PULL = 500;

export type Skies = Readonly<{
  /** The skies that lie over each other, the newest on top; only one of them unless the hour is just turning. */
  layers: readonly Sky[];
  /** The one whose light the words stand in. */
  light: Sky;
  /** The newest has come halfway: from here on the words are read in its light. */
  turned: (sky: Sky) => void;
  /** The newest is all there, and what lies under it goes. */
  settled: (sky: Sky) => void;
}>;

/** One sky gives way to the next one slowly, once its picture is there; nothing on the page moves meanwhile. */
export function useSkies(sky: Sky): Skies {
  const [layers, setLayers] = useState<readonly Sky[]>([sky]);
  const [light, setLight] = useState(sky);
  if (layers[layers.length - 1] !== sky) {
    setLayers([...layers.filter((layer) => layer !== sky), sky]);
  }
  const settled = useCallback(
    (top: Sky) => setLayers((all) => all.slice(Math.max(0, all.indexOf(top)))),
    [],
  );
  return { layers, light, turned: setLight, settled };
}

/** One painting with its ground under it, as long as the page. The first is simply there; a later one fades in. */
function Layer({
  sky,
  road,
  pan,
  first,
  skies,
  painted,
}: Readonly<{
  sky: Sky;
  road: Road;
  pan: Pan;
  first: boolean;
  skies: Skies;
  /** The painting is here. */
  painted: () => void;
}>) {
  const moves = useReduceMotion() === false;
  const [value] = useState(() => new Animated.Value(first ? 1 : 0));
  const [ready, setReady] = useState(first);
  const { turned, settled } = skies;
  useEffect(() => {
    if (first || !ready) return;
    const half = (toValue: number) =>
      Animated.timing(value, {
        toValue,
        duration: moves ? beat.dusk / 2 : 0,
        easing: toValue < 1 ? ease.in : ease.out,
        useNativeDriver: nativeDriver,
        isInteraction: false,
      });
    half(0.5).start(({ finished }) => {
      if (!finished) return;
      turned(sky);
      half(1).start((end) => {
        if (end.finished) settled(sky);
      });
    });
    return () => value.stopAnimation();
    // How the sky came is settled when it comes; `first` turns true once the one below it has gone.
  }, [ready, moves, sky, turned, settled, value]);
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, { backgroundColor: GROUND[sky], opacity: value }]}
    >
      <View style={[s.heaven, { height: PULL + 2, backgroundColor: HEAVEN[sky] }]} />
      <Animated.Image
        accessible={false}
        importantForAccessibility="no"
        source={PICTURES[sky]}
        fadeDuration={0}
        onLoad={() => {
          setReady(true);
          painted();
        }}
        style={{
          position: "absolute",
          left: road.x,
          top: PULL + road.top,
          width: road.width,
          height: road.height,
          transform: pan,
        }}
      />
    </Animated.View>
  );
}

/** The shade in the gate while its lantern is out: deep at night, and by day no more than the shade under an arch. */
const SHADE = { night: { size: 420, most: 1 }, day: { size: 260, most: 0.5 } } as const;

/** The lantern in the open gate: it burns while an event is on, and is out before it begins and once it is over. */
function GateLight({ road, on, day }: Readonly<{ road: Road; on: boolean; day: boolean }>) {
  const { value } = usePresence(on, { rise: beat.reveal, native: nativeDriver });
  const swing = useSwing(on);
  const shade = SHADE[day ? "day" : "night"];
  const at = (size: number) =>
    ({
      position: "absolute",
      width: size * road.scale,
      height: size * road.scale,
      left: road.x + (GATE.x - size / 2) * road.scale,
      top: PULL + road.top + (GATE.y - size / 2) * road.scale,
    }) as const;
  return (
    <>
      <Animated.Image
        accessible={false}
        importantForAccessibility="no"
        source={ART["light-out"]}
        fadeDuration={0}
        style={[
          at(shade.size),
          { opacity: value.interpolate({ inputRange: [0, 1], outputRange: [shade.most, 0] }) },
        ]}
      />
      <Animated.Image
        accessible={false}
        importantForAccessibility="no"
        source={ART["light-lantern"]}
        fadeDuration={0}
        style={[
          at(400),
          {
            opacity: Animated.multiply(
              value,
              swing.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1] }),
            ),
            transform: [
              { scale: swing.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1.05] }) },
            ],
          },
        ]}
      />
    </>
  );
}

/**
 * The place where the roads leave the oasis: its painting by the hour, and the gate that is open when an event is on. No
 * light burns before there is a gate to burn in.
 */
export function Crossroads({
  road,
  pan,
  skies,
  lit,
}: Readonly<{ road: Road; pan: Pan; skies: Skies; lit: boolean | undefined }>) {
  const moves = useReduceMotion() === false;
  const { drawn, value: night } = usePresence(skies.light !== "day", { native: nativeDriver });
  const [here, setHere] = useState(false);
  const painted = () => setHere(true);
  return (
    <Directed
      direction="ltr"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={s.box}
    >
      {skies.layers.map((sky, index) => (
        <Layer key={sky} {...{ sky, road, pan, skies, painted }} first={index === 0} />
      ))}
      <Animated.View style={[StyleSheet.absoluteFill, { transform: pan }]}>
        {here && lit !== undefined ? (
          <GateLight road={road} on={lit} day={skies.light === "day"} />
        ) : null}
        {here && moves && drawn ? (
          <View style={[s.sparks, { top: PULL + road.top + road.height * 0.22 }]}>
            <RisingSparks width={road.width * 0.2} height={road.height * 0.5} night={night} />
          </View>
        ) : null}
      </Animated.View>
    </Directed>
  );
}

const s = StyleSheet.create({
  // Longer than the page at its top, so there is sky when it is pulled down.
  box: { position: "absolute", top: -PULL, bottom: 0, left: 0, right: 0, overflow: "hidden" },
  heaven: { position: "absolute", top: 0, left: 0, right: 0 },
  sparks: { position: "absolute", alignSelf: "center", left: "20%", right: "20%", height: 200 },
});
