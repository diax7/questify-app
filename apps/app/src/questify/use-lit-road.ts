import { useEffect, useRef, useState } from "react";
import { Animated } from "react-native";
import { keyValueStore } from "#src/api/app-session.ts";
import { useInView, useMoment } from "#src/components/sheet-count.ts";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";
import * as Haptics from "#src/platform/haptics.ts";
import { sounds } from "#src/platform/sound.ts";
import { noteYou, recallYou, useYou } from "#src/questify/you-memory.ts";

/** The most lamps that catch light one after the other; what was reached before them burns already. */
const MOST = 3;

/** How far the road is lit when it is first seen. A phone that meets its player shows it as it is. */
export function litFirst(level: number, told: number | undefined): number {
  return told === undefined ? level : Math.min(level, Math.max(1, told, level - MOST));
}

/**
 * How far the road is lit (FR-706): each post that was reached since the player last saw the road catches light once, one
 * after the other, as soon as they see it. A new level has its own moment first; the road follows it. Null until the phone
 * has looked up what they have seen.
 */
export function useLitRoad(level: number): number | null {
  const you = useYou();
  const [lit, setLit] = useState<number | null>(null);
  const quick = useReduceMotion() !== false;
  const inView = useInView();
  const seen = inView && (you?.level ?? level) >= level;
  const plays = lit !== null && lit < level;
  useMoment(plays && seen);
  useEffect(() => void recallYou(keyValueStore), []);
  const known = you !== null;
  const told = you?.post;
  useEffect(() => {
    if (known)
      setLit((now) =>
        now === null || now > level ? litFirst(level, told) : Math.max(now, level - MOST),
      );
  }, [known, told, level]);
  useEffect(() => {
    if (lit === level && told !== level) void noteYou(keyValueStore, { post: level });
  }, [lit, level, told]);
  useEffect(() => {
    if (!plays || !seen) return undefined;
    if (quick) {
      setLit(level);
      return undefined;
    }
    const timer = setTimeout(() => {
      setLit(lit + 1);
      sounds.cue("light");
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }, beat.count);
    return () => clearTimeout(timer);
  }, [plays, seen, quick, lit, level]);
  return lit;
}

/** What `now` was until a moment ago: for as long as one picture comes over another, both of them are drawn. */
export function useLate<T>(now: T, ms: number): T {
  const [late, setLate] = useState(now);
  useEffect(() => {
    if (Object.is(late, now)) return undefined;
    const timer = setTimeout(() => setLate(now), ms);
    return () => clearTimeout(timer);
  }, [late, now, ms]);
  return late;
}

/** The light of every post of a road: 1 for the first `lit` of them. One that is reached now takes its time to catch. */
export function useLights(posts: number, lit: number): readonly Animated.Value[] {
  const moves = useReduceMotion() === false;
  const [lights] = useState(() =>
    Array.from({ length: posts }, (_, post) => new Animated.Value(post < lit ? 1 : 0)),
  );
  const before = useRef(lit);
  useEffect(() => {
    const was = before.current;
    before.current = lit;
    lights.slice(Math.min(was, lit), Math.max(was, lit)).forEach((light) => {
      const toValue = lit > was ? 1 : 0;
      if (moves)
        Animated.timing(light, {
          toValue,
          duration: beat.reveal,
          easing: ease.out,
          useNativeDriver: nativeDriver,
        }).start();
      else light.setValue(toValue);
    });
  }, [lights, lit, moves]);
  return lights;
}
