import { useEffect, useRef, useState } from "react";
import { Animated } from "react-native";
import type { Rise } from "#src/climb/climb-plan.ts";
import { useMoment } from "#src/components/sheet-count.ts";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";
import * as Haptics from "#src/platform/haptics.ts";

/** One step takes this long; many are run, so the whole way never takes longer than a breath. */
export const stepTime = (steps: number): number =>
  Math.min(beat.arrive, Math.round(beat.breathe / Math.max(1, steps)));

export type OwnClimb = Readonly<{
  /** How many steps the player still stands under their own, on the way from one to the next. */
  left: Animated.Value;
  /** The same as a whole number, for what is written on the step. */
  toGo: number;
  arrived: boolean;
}>;

/**
 * Walks the player's own row from where this phone last showed it up to where it stands now, step by step. It waits until
 * the page is looked at and everybody has come in (`after`), goes on where it was when something lay over it, and stands
 * there at once without motion.
 */
export function useOwnClimb({
  rise,
  watched,
  after,
}: Readonly<{ rise: Rise | null; watched: boolean; after: number }>): OwnClimb {
  const [steps] = useState(rise === null ? 0 : rise.from - rise.to);
  const [left] = useState(() => new Animated.Value(steps));
  const [toGo, setToGo] = useState(steps);
  const [ready, setReady] = useState(steps === 0);
  const reached = useRef(steps);
  const still = useReduceMotion();
  const arrived = toGo === 0;
  useMoment(!arrived && still !== true);

  useEffect(() => {
    if (ready || !watched) return;
    const timer = setTimeout(() => setReady(true), after);
    return () => clearTimeout(timer);
  }, [ready, watched, after]);

  useEffect(() => {
    if (reached.current === 0 || still === undefined) return;
    const stand = (at: number) => {
      reached.current = at;
      setToGo(at);
    };
    if (still) {
      left.setValue(0);
      stand(0);
      return;
    }
    if (!ready || !watched) return;
    let run: Animated.CompositeAnimation | undefined;
    const walk = (to: number) => {
      run = Animated.timing(left, {
        toValue: to,
        duration: stepTime(steps),
        easing: ease.inOut,
        useNativeDriver: nativeDriver,
        isInteraction: false,
      });
      run.start(({ finished }) => {
        if (!finished) return;
        stand(to);
        if (to > 0) walk(to - 1);
        else void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
      });
    };
    walk(reached.current - 1);
    return () => run?.stop();
  }, [ready, watched, still, steps, left]);

  return { left, toGo, arrived };
}
