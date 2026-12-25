import { router, useIsFocused } from "expo-router";
import { useEffect, useRef, useState } from "react";
import type { Door } from "#src/join/door.ts";
import type { Joined } from "#src/join/door-view.ts";
import { letIn, type JoinedShow } from "#src/join/use-joined.ts";
import { beat } from "#src/motion/timing.ts";
import { followWithStory, goIn, storyDue } from "#src/onboarding/open-joined.ts";
import { useJoinExplainer } from "#src/push/PushExplainer.tsx";

/** Into the event, or on with the story that a new phone shows after a join (FR-1801). */
type Way = "event" | "story";

/** Whether the story follows here: after a join that let the person in, once per phone, and never in a rehearsal. */
function useTells(door: Door, joined: Joined | undefined): boolean {
  const enters = letIn(joined) && door.kind !== "rehearsal";
  const [due, setDue] = useState(false);
  useEffect(() => {
    if (!enters) return;
    let current = true;
    void storyDue().then((is) => {
      if (current) setDue(is);
    });
    return () => {
      current = false;
    };
  }, [enters]);
  return due;
}

/** Whether the open gate has stood there, with everything shown and answered, for as long as a card of the story does. */
function useWatched(stands: boolean, byHand: boolean): boolean {
  const [watched, setWatched] = useState(false);
  const looked = useIsFocused();
  const plays = stands && looked && !byHand;
  useEffect(() => {
    if (!plays) return;
    const timer = setTimeout(() => setWatched(true), beat.story);
    return () => clearTimeout(timer);
  }, [plays]);
  return watched;
}

/** The question about notifications (FR-1105): it comes after the show, or at once when the person wants to go on. */
function useQuestion(joined: Joined | undefined, now: boolean) {
  const explainer = useJoinExplainer(joined !== undefined && now);
  return { explainer, free: joined === undefined || explainer.settled };
}

/** Goes there, once. A rehearsal is not a join: no story belongs to it, and the event opens as on any other day. */
function useFollows(way: Way | undefined, door: Door, eventId: string): void {
  const gone = useRef(false);
  const latest = useRef(door);
  latest.current = door;
  useEffect(() => {
    if (way === undefined || gone.current) return;
    gone.current = true;
    if (latest.current.kind === "rehearsal") router.replace(`/event/${eventId}`);
    else if (way === "story") followWithStory(eventId);
    else void goIn(eventId);
  }, [way, eventId]);
}

/**
 * The way on from the open gate, which is the story's first card. "Go to the event" leads there at any moment (R14); on a
 * phone that has not told its story yet the other cards follow by themselves, or by "Next" for a person whose phone moves
 * nothing.
 */
export function useWayOn(
  door: Door,
  joined: Joined | undefined,
  show: JoinedShow,
  { eventId, byHand }: Readonly<{ eventId: string; byHand: boolean }>,
) {
  const [tapped, setTapped] = useState<Way>();
  const busy = tapped !== undefined;
  const tells = useTells(door, joined);
  const { explainer, free } = useQuestion(joined, show.settled || busy);
  const watched = useWatched(tells && free, byHand);
  const way = tapped ?? (watched ? "story" : undefined);
  useFollows(free ? way : undefined, door, eventId);
  return {
    explainer,
    busy,
    go: () => setTapped("event"),
    next: tells && byHand ? () => setTapped("story") : undefined,
  };
}
