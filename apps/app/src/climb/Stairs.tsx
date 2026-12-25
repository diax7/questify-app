import { EXPEDITION as c } from "@questify/shared";
import { Animated, StyleSheet, View } from "react-native";
import { Painted } from "#src/art/Painted.tsx";
import {
  LANDING,
  footOf,
  stepTop,
  stepsDown,
  type ClimbPlan,
  type Rise,
  type Step,
} from "#src/climb/climb-plan.ts";
import { Stone, TREAD } from "#src/climb/Stone.tsx";
import { usePresence } from "#src/motion/use-presence.ts";
import { nativeDriver } from "#src/motion/timing.ts";

/** Each step lies a little deeper in the night than the one above it, down to this shade. */
const DARKER = 0.045;
const DARKEST = 0.36;
const shadeOf = (index: number): number => Math.min(DARKEST, index * DARKER);
/** No joint stands over the one in the next step. */
const laidAt = (index: number) => (index % 2 === 0 ? "even" : "odd");

/** The light on the stone the player stands on, and on the ones they come up over. */
export type StairLight = Readonly<{
  /** It comes with the player, not before them. */
  on: boolean;
  /** The player's own step, counted from the terrace; null when they stand on none. */
  own: number | null;
  /** Their way up, and how many steps of it are left. */
  rise: Rise | null;
  left: Animated.Value;
}>;

/** The stairs down to the lower edge of the screen, with people on them or not. The stones never move; their light does. */
export function Stairs({
  plan,
  height,
  light,
}: Readonly<{ plan: ClimbPlan; height: number; light: StairLight }>) {
  const steps = stepsDown(plan, height);
  const foot = footOf(plan, steps.length - 1);
  const { landingBefore } = plan;
  const { drawn, value } = usePresence(light.on, { native: nativeDriver });
  return (
    <View pointerEvents="none" aria-hidden style={[s.stairs, { height }]}>
      {steps.map(({ top, ...stone }, index) => (
        <View key={index} style={[s.step, { top }]}>
          <Stone {...stone} laid={laidAt(index)} />
          <View style={[s.shade, { opacity: shadeOf(index) }]} />
        </View>
      ))}
      {foot < height ? <Ground top={foot} height={height - foot} /> : null}
      <Painted name="light-road" style={[s.spill, spillOf(plan)]} />
      {landingBefore === null ? null : (
        <View style={[s.landing, { top: stepTop(plan, landingBefore) - LANDING }]}>
          {[0, 1, 2].map((dot) => (
            <View key={dot} style={s.dot} />
          ))}
        </View>
      )}
      {drawn ? (
        <Animated.View style={[s.stairs, { height, opacity: value }]}>
          {steps.map((step, index) => (
            <Lit key={index} index={index} step={step} light={light} />
          ))}
        </Animated.View>
      ) : null}
    </View>
  );
}

/** The ground gets darker in so many strips, from the shade of the last step to the lower edge of the screen. */
const STRIPS = 16;
/** So high is the picture of a stone whose tread reaches over this much ground. */
const LYING = 1 / TREAD;

/** What lies before the lowest step in a high window: the same stone, and the night on it. */
const Ground = ({ top, height }: Readonly<{ top: number; height: number }>) => (
  <View style={[s.step, s.ground, { top, height }]}>
    <Painted name="climb-step" style={[s.lying, { height: height * LYING }]} />
    {Array.from({ length: STRIPS }, (_, strip) => (
      <View
        key={strip}
        style={[s.strip, { opacity: DARKEST + ((1 - DARKEST) * (strip + 1)) / STRIPS }]}
      />
    ))}
  </View>
);

/** The light of a step fades at both ends of it: how large the dark there is, in heights of the step, and how much of it lies outside. */
const DARK = 2.8;
const BEYOND = 0.74;

/** What falls down the first steps from the lit gate over them. */
const spillOf = ({ line, step }: ClimbPlan) => ({ top: line - step * 1.5, height: step * 5 });

/** The light on a step. It comes and goes with the player, and while they come up it goes from step to step with them. */
function useLamp(index: number, { own, rise, left }: StairLight) {
  const { drawn, value } = usePresence(index === own, { native: nativeDriver });
  if (rise === null || index < rise.to || index > rise.from) return { drawn, light: value };
  const at = index - rise.to;
  const passes = left.interpolate({
    inputRange: [at - 1, at, at + 1],
    outputRange: [0, 1, 0],
    extrapolate: "clamp",
  });
  return { drawn: true, light: passes };
}

/** The same stone with a lantern before it. */
function Lit({
  index,
  step: { top, height, tread },
  light,
}: Readonly<{ index: number; step: Step; light: StairLight }>) {
  const lamp = useLamp(index, light);
  if (!lamp.drawn) return null;
  const end = { top: -height * 0.9, width: height * DARK, height: height * DARK };
  const out = -height * DARK * BEYOND;
  return (
    <Animated.View style={[s.step, { top, opacity: lamp.light }]}>
      <Painted name="light-road" style={[s.glow, { top: -height * 0.8, height: height * 2.6 }]} />
      <View style={[s.lamp, { height }]}>
        <View style={s.amber}>
          <Stone height={height} tread={tread} laid={laidAt(index)} lit />
        </View>
        <Painted name="light-out" style={[s.ends, end, { start: out }]} />
        <Painted name="light-out" style={[s.ends, end, { end: out }]} />
      </View>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  stairs: { position: "absolute", top: 0, start: 0, end: 0 },
  step: { position: "absolute", start: 0, end: 0 },
  shade: { ...StyleSheet.absoluteFill, backgroundColor: "#120801" },
  ground: { overflow: "hidden", backgroundColor: "#120801" },
  lying: { position: "absolute", top: 0, start: "-12%", width: "124%" },
  strip: { flex: 1, backgroundColor: "#120801" },
  spill: { position: "absolute", start: "-10%", width: "120%", opacity: 0.42 },
  landing: {
    position: "absolute",
    start: 0,
    end: 0,
    height: LANDING,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#1E1006",
  },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: c.edge },
  glow: { position: "absolute", start: "-12%", width: "124%" },
  lamp: { overflow: "hidden" },
  // The stone under it still shows, so it is a lit stone and not a bright bar.
  amber: { opacity: 0.88 },
  ends: { position: "absolute", opacity: 0.5 },
});
