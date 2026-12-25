import { useEffect, useMemo, useRef, useState } from "react";
import { Animated } from "react-native";
import { keyValueStore } from "#src/api/app-session.ts";
import { useCovered, useMoment } from "#src/components/sheet-count.ts";
import type { Category } from "#src/event/quests-api.ts";
import { useReduceMotion } from "#src/motion/settings.ts";
import { ease, nativeDriver } from "#src/motion/timing.ts";
import { sounds } from "#src/platform/sound.ts";
import {
  lastOf,
  litOf,
  newlyLit,
  noteTrail,
  sameLit,
  type TrailMemory,
} from "#src/trail/trail-memory.ts";
import { MOMENT, SPANS, type Playing } from "#src/trail/trail-moment.ts";

/** The stop that catches light, or will as soon as it is seen. */
export type Kindled = Pick<Playing, "id" | "clock" | "walks">;

export type Lanterns = Readonly<{
  kindled: Kindled | null;
  /** It is still dark. */
  waits: boolean;
  /** Reduce Motion: everything simply is as it will be. */
  still: boolean;
  /** The trail is in front, or comes back from under a sheet that falls. */
  watched: boolean;
}>;

/**
 * What the phone has not shown yet, and the stop of it that will move. A new clock for every one of them. The fennec walks on
 * from there when the next stop is another one now, also after several quests in a row.
 */
function useKindled(due: string | null, nextId: string | null): Kindled | null {
  // The next stop as it was before the newest list: where the fennec still stands.
  const stood = useRef<string | null | undefined>(undefined);
  const kindled = useMemo(
    () =>
      due === null
        ? null
        : {
            id: due,
            clock: new Animated.Value(0),
            walks: stood.current !== nextId,
          },
    // Of the list that brought it: a later one does not begin the moment again.
    [due],
  );
  useEffect(() => {
    if (due === null) stood.current = nextId;
  }, [due, nextId]);
  return kindled;
}

/**
 * Which lantern catches light. A quest done since this phone last showed the trail waits, still dark, until the player
 * looks at the trail (`watched`); then it burns, and the phone notes it. Without motion it simply burns.
 */
export function useLanterns({
  eventId,
  stages,
  memory,
  nextId,
  opened,
  here,
}: Readonly<{
  eventId: string;
  stages: readonly Category[];
  memory: TrailMemory;
  nextId: string | null;
  /** The quest whose page was open last. */
  opened: string | null;
  /** The trail is what the player is at, with or without a sheet over it. */
  here: boolean;
}>): Lanterns {
  const still = useReduceMotion();
  const watched = !useCovered() && here;
  const due = lastOf(newlyLit(stages, nextId, memory.lit), opened);
  const kindled = useKindled(due, nextId);
  const [started, setStarted] = useState<Kindled | null>(null);
  const lit = useMemo(() => litOf(stages, nextId), [stages, nextId]);
  const latest = useRef(lit);
  latest.current = lit;
  // From the time it waits behind its seal, or news would come in as soon as the seal goes.
  useMoment(here && kindled !== null && still !== true);

  // The first visit, a quest that is open again, and the fennec at a stop that burns change this without a word.
  useEffect(() => {
    if (due !== null) return;
    if (!sameLit(lit, memory.lit)) void noteTrail(keyValueStore, eventId, { lit });
  }, [due, lit, memory.lit, eventId]);

  useEffect(() => {
    if (kindled === null || !watched || still === undefined) return;
    const burns = latest.current;
    const note = () => void noteTrail(keyValueStore, eventId, { lit: burns });
    if (still) {
      sounds.cue("light");
      note();
      return;
    }
    setStarted(kindled);
    const sound = setTimeout(() => sounds.cue("light"), SPANS.lamp[0]);
    const run = Animated.timing(kindled.clock, {
      toValue: MOMENT,
      duration: MOMENT,
      easing: ease.even,
      useNativeDriver: nativeDriver,
      isInteraction: false,
    });
    run.start(note);
    return () => {
      clearTimeout(sound);
      run.stop();
    };
  }, [kindled, watched, still, eventId]);

  const waits = still !== true && kindled !== null && started !== kindled;
  return { kindled, waits, still: still === true, watched };
}
