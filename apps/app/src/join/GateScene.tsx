import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Image, StyleSheet } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { Guide } from "#src/art/Guide.tsx";
import { ART } from "#src/art/registry.ts";
import type { SceneRoom } from "#src/components/arrival-room.ts";
import { Directed } from "#src/i18n/Directed.tsx";
import { EventCover, type Covered } from "#src/join/EventCover.tsx";
import { DOORWAY, GATE_ASPECT, gateIn, type GateRoom } from "#src/join/gate-room.ts";
import { Enter } from "#src/motion/Enter.tsx";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";

/** The morning sky over the gate, the same as over the town. */
const MORNING = "#F7D5B5";

/** The way in: 0 before the closed gate, 1 as it stands open, 2 inside. It is walked once, when a person gets in. */
function useWalk(inside: boolean): Animated.Value {
  const moves = useReduceMotion() === false;
  const [way] = useState(() => new Animated.Value(inside ? 2 : 0));
  const arrived = useRef(inside);
  useEffect(() => {
    if (!inside) return;
    if (arrived.current || !moves) {
      arrived.current = true;
      way.setValue(2);
      return;
    }
    arrived.current = true;
    const step = (toValue: number, duration: number, easing: (at: number) => number) =>
      Animated.timing(way, {
        toValue,
        duration,
        easing,
        useNativeDriver: nativeDriver,
        isInteraction: false,
      });
    const walk = Animated.sequence([
      step(1, beat.arrive, ease.out),
      step(2, beat.reveal, ease.inOut),
    ]);
    walk.start();
    return () => walk.stop();
  }, [inside, moves, way]);
  return way;
}

type Range = readonly [inputs: number[], outputs: number[]];
const along = (way: Animated.Value, [inputRange, outputRange]: Range) =>
  way.interpolate({ inputRange, outputRange, extrapolate: "clamp" });

/** Both pictures of the gate, in one place: it opens where it stands, and then a person walks through it. */
function Gate({ gate, way }: Readonly<{ gate: GateRoom; way: Animated.Value }>) {
  const { width, height, x, y } = gate;
  const sun = width * 1.5;
  return (
    <Animated.View
      style={[
        s.gate,
        {
          width,
          height,
          left: x,
          top: y,
          opacity: along(way, [
            [0, 1.45, 1.95],
            [1, 1, 0],
          ]),
          transform: [
            {
              scale: along(way, [
                [1, 2],
                [1, 2.7],
              ]),
            },
          ],
        },
      ]}
    >
      <Image
        accessible={false}
        importantForAccessibility="no"
        source={ART["light-lantern"]}
        resizeMode="stretch"
        fadeDuration={0}
        style={{
          position: "absolute",
          width: sun,
          height: sun,
          left: (width - sun) / 2,
          top: height * 0.62 - sun / 2,
        }}
      />
      <Art name="gate-closed" size={width} aspect={GATE_ASPECT} style={s.leaf} />
      <Animated.View
        style={[
          s.leaf,
          {
            opacity: along(way, [
              [0, 1],
              [0, 1],
            ]),
          },
        ]}
      >
        <Art name="gate-open" size={width} aspect={GATE_ASPECT} />
      </Animated.View>
    </Animated.View>
  );
}

/** The event behind the gate comes nearer until it fills the scene. */
function Beyond({ way, children }: Readonly<{ way: Animated.Value; children: ReactNode }>) {
  const scale = along(way, [
    [1.2, 2],
    [1.14, 1],
  ]);
  const opacity = along(way, [
    [1.2, 1.85],
    [0, 1],
  ]);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity, transform: [{ scale }] }]}>
      {children}
    </Animated.View>
  );
}

/**
 * The gate of the event under the open sky, with the light behind it. It is closed until a person is in; then it opens
 * and `event` is what they see (ADR-844). `past` shows an event that is over without its gate; `waits` puts the fennec
 * before the closed one. Decorative.
 */
export function GateScene({
  room,
  event,
  stage = "outside",
}: Readonly<{
  room: SceneRoom;
  event?: Covered | undefined;
  stage?: "outside" | "waits" | "past" | "inside";
}>) {
  const gate = gateIn(room);
  const way = useWalk(stage === "inside");
  const keeper = Math.round(gate.height * 0.6);
  return (
    <Directed
      direction="ltr"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        s.scene,
        { width: gate.scene.width, height: gate.scene.height },
        room.wide && s.framed,
      ]}
    >
      <Image source={ART["paper-fade"]} resizeMode="stretch" fadeDuration={0} style={s.fill} />
      {stage === "past" && event !== undefined ? (
        <EventCover event={event} past />
      ) : (
        <>
          {event === undefined ? null : (
            <Beyond way={way}>
              <EventCover event={event} />
            </Beyond>
          )}
          <Gate gate={gate} way={way} />
        </>
      )}
      {room.wide ? null : (
        <Image source={ART["paper-fade"]} resizeMode="stretch" fadeDuration={0} style={s.foot} />
      )}
      {stage === "waits" ? (
        <Enter style={[s.keeper, { left: gate.x + gate.width * 0.5 - keeper / 2 }]}>
          <Guide pose="wait" size={keeper} />
        </Enter>
      ) : null}
    </Directed>
  );
}

const s = StyleSheet.create({
  scene: { overflow: "hidden", backgroundColor: MORNING },
  framed: { borderRadius: 28, margin: 18 },
  fill: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%" },
  foot: { position: "absolute", bottom: 0, left: 0, width: "100%", height: 46 },
  gate: { position: "absolute", transformOrigin: DOORWAY },
  leaf: { position: "absolute", top: 0, left: 0 },
  keeper: { position: "absolute", bottom: 0 },
});
