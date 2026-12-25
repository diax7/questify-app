import { blinks, GUIDE_LIDS, type BlinkingPose } from "@questify/shared";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import type { ArtName } from "#src/art/registry.ts";
import { SwingingLantern } from "#src/art/SwingingLantern.tsx";
import { Breathe } from "#src/motion/Breathe.tsx";
import { scatter } from "#src/motion/plan.ts";
import { useInFront, useReduceMotion } from "#src/motion/settings.ts";

/** What the fennec is doing. Each pose belongs to one situation (`docs/design/LANTERN_TRAIL.md`). */
export type Pose = ArtName extends infer Name
  ? Name extends `guide-${infer What}`
    ? Exclude<What, "wave-b">
    : never
  : never;

/** Milliseconds each state of a short gesture lasts, on and off in turn, and the quiet after it. */
type Gesture = Readonly<{ first: number; beats: readonly number[]; rest: number; spread: number }>;

const BLINK: Gesture = { first: 1800, beats: [130], rest: 2600, spread: 3200 };
const WAVE: Gesture = { first: 520, beats: [190, 170, 190, 170, 190], rest: 6500, spread: 4000 };

/** True while the gesture is in its other picture. It comes back at uneven moments; never without motion. */
function useGesture(active: boolean, { first, beats, rest, spread }: Gesture): boolean {
  const inFront = useInFront();
  const moves = useReduceMotion() === false && active && inFront;
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!moves) {
      setOn(false);
      return;
    }
    let count = 0;
    let timer: ReturnType<typeof setTimeout>;
    const play = (beat: number) => {
      const length = beats[beat];
      setOn(length !== undefined && beat % 2 === 0);
      if (length === undefined) count += 1;
      const next = length ?? rest + scatter(count, 9) * spread;
      timer = setTimeout(play, next, length === undefined ? 0 : beat + 1);
    };
    timer = setTimeout(play, first, 0);
    return () => clearTimeout(timer);
  }, [moves, first, beats, rest, spread]);
  return on;
}

/** The open picture. The pose that waves has a second drawing, with the paw turned, and a lantern in the paw swings. */
function Figure({ pose, size, lively }: Readonly<{ pose: Pose; size: number; lively: boolean }>) {
  const waves = pose === "wave";
  const turned = useGesture(lively && waves, WAVE);
  if (pose === "lantern") return <SwingingLantern size={size} active={lively} />;
  if (!waves) return <Art name={`guide-${pose}`} size={size} />;
  return (
    <>
      <Art name="guide-wave" size={size} style={{ opacity: turned ? 0 : 1 }} />
      <View style={[StyleSheet.absoluteFill, { opacity: turned ? 1 : 0 }]}>
        <Art name="guide-wave-b" size={size} />
      </View>
    </>
  );
}

/**
 * The closed eyes, laid over the open ones. Placed from the middle, because a side would change over in a page that
 * reads from right to left and the drawing does not.
 */
function Lids({
  pose,
  size,
  lively,
}: Readonly<{ pose: BlinkingPose; size: number; lively: boolean }>) {
  const closed = useGesture(lively, BLINK);
  const { x, y, width, height } = GUIDE_LIDS[pose];
  return (
    <View style={[StyleSheet.absoluteFill, styles.middle, { opacity: closed ? 1 : 0 }]}>
      <Art
        name={`lids-${pose}`}
        size={size * width}
        aspect={width / height}
        style={{
          transform: [
            { translateX: size * (x + width / 2 - 0.5) },
            { translateY: size * (y + height / 2 - 0.5) },
          ],
        }}
      />
    </View>
  );
}

/**
 * The fennec, who greets, celebrates and stands beside a person who is stuck. It breathes and blinks, it really waves,
 * and its lantern swings. `flip` turns it to face the other way, for a pose that points in a right-to-left page. Decorative.
 */
export function Guide({
  pose,
  size,
  lively = true,
  flip = false,
}: Readonly<{ pose: Pose; size: number; lively?: boolean; flip?: boolean }>) {
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, transform: [{ scaleX: flip ? -1 : 1 }] }}
    >
      <Breathe active={lively} grow={0.018} lift={size * 0.012}>
        <Figure pose={pose} size={size} lively={lively} />
        {blinks(pose) ? <Lids pose={pose} size={size} lively={lively} /> : null}
      </Breathe>
    </View>
  );
}

const styles = StyleSheet.create({
  middle: { alignItems: "center", justifyContent: "center" },
});
