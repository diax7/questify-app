import { useEffect, useRef, useState } from "react";
import type { ArtName } from "#src/art/registry.ts";
import type { Joined } from "#src/join/door-view.ts";
import { useFlight } from "#src/motion/Flight.tsx";
import { beat } from "#src/motion/timing.ts";
import { useAfter } from "#src/motion/use-after.ts";
import * as Haptics from "#src/platform/haptics.ts";
import { sounds } from "#src/platform/sound.ts";

/** Whether this join brought the person in just now: they see the gate open. */
export const letIn = (joined: Joined | undefined): joined is Joined =>
  joined !== undefined && joined.status === "active" && !joined.alreadyMember;

export type JoinedShow = Readonly<{
  /** The welcome points of this join; 0 without any. */
  welcome: number;
  /** "You're in" has its turn, and the purse is there. */
  named: boolean;
  /** The first welcome points are in the purse. */
  landed: boolean;
  /** The way on, and all of the points in the purse with it: the last coins settle after. */
  ready: boolean;
  /** Everything has been shown: a question may come. */
  settled: boolean;
  flight: ReturnType<typeof useFlight>;
}>;

/**
 * What a person sees once the server has let them in, and only then: the gate opens, they walk through it, and the
 * welcome points fly from the card into their purse. With the first of them the way on is there. A tap takes all of it
 * to its end (`EndsOnTap`).
 */
export function useJoined(joined: Joined | undefined, coin: ArtName): JoinedShow {
  const enters = letIn(joined);
  const welcome = enters ? joined.welcome : 0;
  const flight = useFlight(coin);
  const { launch } = flight;
  const [landed, setLanded] = useState(false);
  const thrown = useRef(false);
  // Half of the way through the open gate, and then the end of it (`GateScene`).
  const named = useAfter(enters, 2 * beat.arrive);
  const through = useAfter(joined !== undefined, beat.arrive + beat.reveal);
  // Nobody waits for a coin that got lost on its way.
  const late = useAfter(named, 2 * beat.fly);
  useEffect(() => {
    if (!enters) return;
    // A phone without it simply stays still.
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  }, [enters]);
  useEffect(() => {
    if (!named || welcome === 0 || thrown.current) return;
    thrown.current = true;
    launch(welcome, () => {
      sounds.cue("coins");
      setLanded(true);
    });
  }, [named, welcome, launch]);
  const ready = named && (welcome === 0 || landed || late);
  const seen = useAfter(ready, beat.count);
  return { welcome, named, landed, ready, settled: welcome > 0 ? seen : through, flight };
}
