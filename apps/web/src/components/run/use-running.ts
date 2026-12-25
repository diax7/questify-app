"use client";

import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useBoosts } from "#src/components/run/use-boosts.ts";
import { cheersReadingOf } from "#src/lib/cheers.ts";
import type { RoomQuest, RoomSwitches } from "#src/lib/room.ts";
import { runningNow, type Running } from "#src/lib/running.ts";
import type { ConsoleRead } from "#src/lib/use-console-read.ts";

/** A moment ends by itself, so what stands here is never older than this. */
const EVERY_MS = 30_000;

/** What was read, or `without` when it could not be: it is left out here, and its own page says so. */
const readOr = <T>(state: ConsoleRead<T>, without: T): T =>
  state.kind === "ready" ? state.value : without;

/** What runs in the event right now; null until all of it is known, so that nothing on the page moves when it comes. */
export function useRunning(
  api: string,
  quests: readonly RoomQuest[],
  /** Null while the event's switches are on their way. */
  switches: RoomSwitches | null,
  { open, now }: Readonly<{ open: boolean; now: number }>,
): readonly Running[] | null {
  const boosts = useBoosts(api).state;
  const cheers = useEventRead(`${api}/cheers`, cheersReadingOf, api, EVERY_MS).state;
  if (!open) {
    return [];
  }
  if (switches === null || now === 0 || boosts.kind === "loading" || cheers.kind === "loading") {
    return null;
  }
  return runningNow(
    {
      boosts: switches.boostsOn ? readOr(boosts, []) : [],
      quests,
      cheers: readOr(cheers, null),
    },
    now,
  );
}
