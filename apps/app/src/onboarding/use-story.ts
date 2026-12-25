import { useIsFocused } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Animated } from "react-native";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";
import { useByHand } from "#src/onboarding/use-by-hand.ts";

export type StoryRun = Readonly<{
  index: number;
  last: boolean;
  /** How much of this card's time has gone, from 0 to 1. */
  gone: Animated.Value;
  /** The cards wait for a tap on "Next": without motion, or with a screen reader, nothing moves on by itself. */
  byHand: boolean;
  paused: boolean;
  /** The last card has played: there is nothing left to pause. */
  over: boolean;
  next: () => void;
  back: () => void;
  pause: () => void;
}>;

/**
 * Plays the cards one after another and stops at the last one. It waits while a person holds it, and while another screen
 * lies over it.
 */
export function useStory(count: number, begun: boolean): StoryRun {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [over, setOver] = useState(false);
  /** Counts the cards begun: the first one begins again when a person goes back from it. */
  const [turn, setTurn] = useState(0);
  const [gone] = useState(() => new Animated.Value(0));
  const share = useRef(0);
  const moves = useReduceMotion() === false;
  const byHand = useByHand();
  const looked = useIsFocused();
  const last = index >= count - 1;
  const plays = begun && looked && !paused && !over && moves && !byHand;

  const go = useCallback(
    (to: number) => {
      share.current = 0;
      gone.setValue(0);
      setOver(false);
      setTurn((before) => before + 1);
      setIndex(Math.min(Math.max(to, 0), Math.max(count - 1, 0)));
    },
    [count, gone],
  );

  useEffect(() => {
    if (!plays) return;
    const run = Animated.timing(gone, {
      toValue: 1,
      duration: beat.story * (1 - share.current),
      easing: ease.even,
      useNativeDriver: nativeDriver,
      isInteraction: false,
    });
    run.start(({ finished }) => {
      if (!finished) return;
      if (last) setOver(true);
      else go(index + 1);
    });
    return () => {
      // What is left of this card is played when the person goes on.
      gone.stopAnimation((value) => {
        share.current = value < 1 ? value : 0;
      });
    };
  }, [plays, turn, index, last, go, gone]);

  return {
    index,
    last,
    gone,
    byHand,
    paused,
    over,
    next: () => {
      if (!last) go(index + 1);
    },
    back: () => go(index - 1),
    pause: () => setPaused((now) => !now),
  };
}
