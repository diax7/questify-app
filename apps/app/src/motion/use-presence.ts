import { useEffect, useState } from "react";
import { Animated } from "react-native";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease } from "#src/motion/timing.ts";

export type Presence = Readonly<{
  /** Stays true until the part has gone, so it is still on the screen while it leaves. */
  drawn: boolean;
  /** From 0, away, to 1, there. */
  value: Animated.Value;
}>;

/**
 * For a part that comes and goes. Without motion it is simply there, or not. `native` runs it on the UI thread, which can
 * move and fade a part but not change its size. Nothing moves either while the part is not `seen`: a motion ends with the
 * last thing on the screen that shows it, and would never say that the part has gone.
 */
export function usePresence(
  open: boolean,
  {
    rise = beat.arrive,
    native = false,
    seen = true,
  }: Readonly<{ rise?: number; native?: boolean; seen?: boolean }> = {},
): Presence {
  const moves = useReduceMotion() === false && seen;
  const [value] = useState(() => new Animated.Value(open ? 1 : 0));
  const [drawn, setDrawn] = useState(open);
  if (open && !drawn) setDrawn(true);
  useEffect(() => {
    if (!moves) {
      value.setValue(open ? 1 : 0);
      if (!open) setDrawn(false);
      return;
    }
    const run = Animated.timing(value, {
      toValue: open ? 1 : 0,
      duration: open ? rise : beat.arrive,
      easing: open ? ease.out : ease.in,
      useNativeDriver: native,
      isInteraction: false,
    });
    run.start(({ finished }) => {
      if (finished && !open) setDrawn(false);
    });
    return () => run.stop();
  }, [open, moves, rise, native, value]);
  return { drawn, value };
}
