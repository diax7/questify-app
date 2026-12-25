"use client";

import { useEffect, useState } from "react";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { goalsInOrder, goalsOf, isLive, type Goal } from "#src/lib/community.ts";

/** While a goal runs, everything people do moves it; otherwise only its start and its end do. */
const RUNNING_MS = 5_000;
const WAITING_MS = 30_000;

const NONE: readonly Goal[] = [];

/** The event's community goals: what runs, what comes next, and what is over. */
export function useGoals(api: string) {
  const [running, setRunning] = useState(false);
  const read = useEventRead(
    `${api}/community-goals`,
    goalsOf,
    api,
    running ? RUNNING_MS : WAITING_MS,
  );
  const goals = read.state.kind === "ready" ? goalsInOrder(read.state.value) : NONE;
  const runs = goals.some(isLive);
  useEffect(() => setRunning(runs), [runs]);
  return { read, goals };
}
