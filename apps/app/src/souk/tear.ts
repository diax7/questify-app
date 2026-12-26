import { useEffect, useState } from "react";
import { Animated } from "react-native";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";
import { useAfter } from "#src/motion/use-after.ts";

/** A ticket that waits, one that is being torn in front of the player, and one that was torn before. */
export type Tear = "whole" | "tears" | "torn";

/** The seal is pressed on the ticket this long after it starts to fall, and lands at the end of the tear. */
const LANDS = beat.arrive + beat.press + beat.stamp;

/**
 * How a ticket is torn (section 3.5): its small piece falls off, the seal comes down on what is left, and when it has
 * landed the paper is that of a used ticket, which says what became of it. Without motion it is the torn ticket at once.
 * `told` is when that is news to say aloud: as the seal lands, or at once where nothing moves. A ticket that was used
 * before the player came is none, unless it `stays` as one torn while they are here.
 */
export function useTear(tear: Tear, stays: boolean) {
  const reduced = useReduceMotion();
  const moves = reduced === false;
  const plays = tear === "tears";
  const pressed = useAfter(plays, beat.arrive);
  const landed = useAfter(plays, LANDS);
  const [waited] = useState(tear !== "torn");
  const told = landed || (reduced === true && tear === "torn" && (stays || waited));
  const [falls] = useState(() => new Animated.Value(tear === "torn" ? 1 : 0));
  const [pales] = useState(() => new Animated.Value(tear === "torn" ? 1 : 0));
  useEffect(() => {
    if (tear !== "tears" || !moves) {
      falls.setValue(tear === "whole" ? 0 : 1);
      pales.setValue(tear === "whole" ? 0 : 1);
      return undefined;
    }
    const timing = { duration: beat.arrive, useNativeDriver: nativeDriver, isInteraction: false };
    const run = Animated.parallel([
      Animated.timing(falls, { ...timing, toValue: 1, easing: ease.in }),
      Animated.timing(pales, { ...timing, toValue: 1, easing: ease.out, delay: LANDS }),
    ]);
    run.start();
    return () => run.stop();
  }, [tear, moves, falls, pales]);
  return { falls, pales, pressed, landed, told };
}
