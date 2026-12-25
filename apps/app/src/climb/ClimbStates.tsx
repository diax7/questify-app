import { type ReactNode } from "react";
import { Animated, ScrollView, StyleSheet, View } from "react-native";
import type { Pull } from "#src/api/use-fresh.ts";
import { Painted } from "#src/art/Painted.tsx";
import { Flight, OnStep } from "#src/climb/Climb.tsx";
import { seatOf, type ClimbPlan } from "#src/climb/climb-plan.ts";
import { faceOn, onSeat } from "#src/climb/ClimbRow.tsx";
import { Stairs } from "#src/climb/Stairs.tsx";
import { ENDS_AT_ITS_SIDES } from "#src/components/ends-at-its-sides.ts";
import { pullControl } from "#src/components/pull-control.tsx";
import { Bone, Loading } from "#src/motion/Skeleton.tsx";
import { nativeDriver } from "#src/motion/timing.ts";
import { usePresence } from "#src/motion/use-presence.ts";

const still = new Animated.Value(0);
const DARK = { on: false, own: null, rise: null, left: still } as const;

/** The stairs without anybody. While the ranking is on its way, a faint light lies on every step where somebody will stand. */
export function EmptyStairs({
  plan,
  height,
  waiting,
}: Readonly<{ plan: ClimbPlan; height: number; waiting: boolean }>) {
  const seat = seatOf(plan);
  const face = faceOn(seat, false);
  return (
    <Flight plan={plan} height={height} steps={waiting ? plan.steps : 0} edge={0}>
      <Stairs plan={plan} height={height} light={DARK} />
      {waiting ? (
        <Loading>
          <View style={[s.bones, { height }]}>
            {Array.from({ length: plan.steps }, (_, index) => (
              <OnStep key={index} plan={plan} index={index}>
                <View style={onSeat(seat)}>
                  <View style={s.mark} />
                  <Bone width={face} height={face} radius={face / 2} />
                  <View style={s.name}>
                    <Bone width={`${64 - (index % 3) * 12}%`} height={13} radius={7} />
                  </View>
                  <Bone width={36} height={13} radius={7} />
                </View>
              </OnStep>
            ))}
          </View>
        </Loading>
      ) : null}
    </Flight>
  );
}

const FADE = 120;
const NIGHT = "#102A24";

/** While nobody stands on the stairs they go down into the night, where words can be read. It lifts when somebody comes. */
export function Dark({ line, lies }: Readonly<{ line: number; lies: boolean }>) {
  const { drawn, value } = usePresence(lies, { native: nativeDriver });
  if (!drawn) return null;
  return (
    <Animated.View pointerEvents="none" style={[s.dark, { top: line, opacity: value }]}>
      <Painted name="night-fade" style={s.fade} />
      <View style={s.night} />
    </Animated.View>
  );
}

/** The climb without players: who or what stands before the gate, and the words in the dark under it. */
export function AtTheGate({
  line,
  edge,
  pull,
  before,
  children,
}: Readonly<{
  /** From the top of the climb to the edge of the terrace. */
  line: number;
  edge: number;
  pull: Pull;
  before?: ReactNode;
  children: ReactNode;
}>) {
  return (
    <ScrollView
      style={StyleSheet.absoluteFill}
      contentContainerStyle={[s.page, { paddingBottom: edge + 16 }, ENDS_AT_ITS_SIDES]}
      {...pullControl(pull)}
    >
      <View style={[s.before, { height: line }]}>{before}</View>
      <View style={[s.words, before !== undefined && s.lower]}>{children}</View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  bones: { opacity: 0.3 },
  mark: { width: 34 },
  name: { flex: 1 },
  dark: { position: "absolute", start: 0, end: 0, bottom: 0 },
  fade: { width: "100%", height: FADE },
  night: { flex: 1, backgroundColor: NIGHT },
  page: { flexGrow: 1 },
  before: { alignItems: "center", justifyContent: "flex-end", paddingBottom: 8 },
  words: { flexGrow: 1, paddingHorizontal: 18 },
  // Words that come first stand below the last steps that still catch the light.
  lower: { paddingTop: 44 },
});
