import type { Animated } from "react-native";

type Run = Pick<Animated.CompositeAnimation, "start" | "stop">;
type Part = Pick<Animated.Value, "setValue">;

/**
 * Plays a motion that brings several parts from 0, away, to 1, there; gives what ends it. However it ends, all of them are
 * there: a part that is replaced on its way stops, and with it everything that moves beside it.
 */
export function allLand(run: Run, parts: readonly Part[]): () => void {
  const land = () => {
    for (const part of parts) part.setValue(1);
  };
  run.start(({ finished }) => {
    if (!finished) land();
  });
  return () => {
    run.stop();
    land();
  };
}
