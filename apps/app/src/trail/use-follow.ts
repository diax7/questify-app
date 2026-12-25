import { useEffect, useLayoutEffect, useRef } from "react";
import { leaveOf, placeOf, shiftOf, startOf, type Seen } from "#src/trail/trail-view.ts";
import type { Lanterns } from "#src/trail/use-lanterns.ts";
import type { Road } from "#src/trail/use-road.ts";

/**
 * The view waits at the stop that was just finished and goes on to the next one, with the light when that leads there. A
 * player who has moved the road since they came back to it is left where they are. At any other time it stays where it is
 * under their eyes, whatever grows around it.
 */
export function useFollow(
  road: Pick<Road, "at" | "touched" | "jump" | "shift" | "glide">,
  { items, open, view, kindled, still, watched }: Seen & Readonly<{ open: boolean }> & Lanterns,
): void {
  const now = { items, open, view, still, watched };
  const latest = useRef(now);
  const before = useRef<Seen>(now);
  const start = useRef<number | null>(null);
  latest.current = now;
  const { at, touched, jump, shift, glide } = road;

  useEffect(() => {
    if (!watched) touched.current = false;
  }, [watched, touched]);

  useLayoutEffect(() => {
    start.current = null;
    if (kindled === null) return;
    const back = { ...latest.current, before: before.current.items, y: at.current };
    // What the finished quest has changed on the road belongs to its moment.
    before.current = latest.current;
    start.current = startOf({ ...back, id: kindled.id, touched: touched.current });
    if (start.current !== null) jump(start.current);
  }, [kindled, at, touched, jump]);
  useLayoutEffect(() => {
    const seen = { items, view };
    const by = shiftOf(before.current, seen, at.current);
    before.current = seen;
    if (by === 0) return;
    if (start.current !== null) start.current += by;
    shift(by);
  }, [items, view, at, shift]);

  useEffect(() => {
    if (kindled === null || !watched || start.current === null) return;
    // Once more: a list that was hidden may not have moved.
    jump(start.current);
    const { items: rows, open: opens, view: height, still: calm } = latest.current;
    const goal = placeOf(rows, opens, height);
    if (goal === null || calm || touched.current) return;
    glide(goal, leaveOf(rows, kindled.id, opens));
  }, [kindled, watched, touched, jump, glide]);
}
