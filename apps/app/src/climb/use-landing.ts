import { useEffect, useState } from "react";
import { Animated } from "react-native";
import { allLand } from "#src/motion/all-land.ts";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";

/** The third rises first, then the second, the first last; by where they stand: second, first, third. */
const TURNS = [1, 2, 0] as const;
/** When the last of the three stands. */
export const LANDED = beat.arrive * 3 + beat.arrive;

/** What each of the three does, from 0 to 1: its block comes up from the ground, then its player lands on it. */
export type Landing = readonly Readonly<{ block: Animated.Value; face: Animated.Value }>[];

/** The first three take their places, once, when `plays`; without it, and without motion, they simply stand there. */
export function useLanding(plays: boolean): Landing {
  const moves = useReduceMotion() === false && plays;
  const [landing] = useState<Landing>(() =>
    TURNS.map(() => ({
      block: new Animated.Value(moves ? 0 : 1),
      face: new Animated.Value(moves ? 0 : 1),
    })),
  );
  useEffect(() => {
    if (!moves) {
      for (const { block, face } of landing) {
        block.setValue(1);
        face.setValue(1);
      }
      return undefined;
    }
    const rise = (value: Animated.Value, delay: number, duration: number) =>
      Animated.timing(value, {
        toValue: 1,
        delay,
        duration,
        easing: ease.settle,
        useNativeDriver: nativeDriver,
        isInteraction: false,
      });
    const run = Animated.parallel(
      landing.flatMap(({ block, face }, slot) => {
        const turn = ((TURNS[slot] ?? 0) * beat.arrive) / 2;
        return [rise(block, turn, beat.reveal), rise(face, turn + beat.arrive, beat.arrive)];
      }),
    );
    return allLand(
      run,
      landing.flatMap(({ block, face }) => [block, face]),
    );
  }, [moves, landing]);
  return landing;
}
