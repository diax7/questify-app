import type { MyEvent } from "#src/event/launch.ts";
import { phaseOf, type Phase } from "#src/home/now.ts";

export type HomeGroups<E extends MyEvent = MyEvent> = Readonly<{
  live: readonly E[];
  upcoming: readonly E[];
  past: readonly E[];
}>;

const instant = (value: string | null | undefined): number | null => {
  const time = value === null || value === undefined ? Number.NaN : Date.parse(value);
  return Number.isNaN(time) ? null : time;
};

/** Ascending; an event without a date comes last. */
const bySoonest = (a: MyEvent, b: MyEvent): number => {
  const first = instant(a.startsAt);
  const second = instant(b.startsAt);
  if (first === second) return 0;
  if (first === null) return 1;
  if (second === null) return -1;
  return first - second;
};

const endedAt = (event: MyEvent): number | null => instant(event.endsAt) ?? instant(event.startsAt);

/** Descending; an event without a date comes last. */
const byNewest = (a: MyEvent, b: MyEvent): number => {
  const first = endedAt(a);
  const second = endedAt(b);
  if (first === second) return 0;
  if (first === null) return 1;
  if (second === null) return -1;
  return second - first;
};

/**
 * The player's events as Questify Home groups them (FR-832), where they stand `now`, as the event at the gate does: live;
 * upcoming (or a rehearsal's draft), soonest first; past, newest first. Pending and declined requests sit in the group of
 * their event, so their note shows where the event is. The sort is stable, so equal dates keep the server's order.
 */
export function groupEvents<E extends MyEvent>(events: readonly E[], now: number): HomeGroups<E> {
  const inPhase = (phase: Phase) => events.filter((event) => phaseOf(event, now) === phase);
  return {
    live: inPhase("live"),
    upcoming: inPhase("soon").sort(bySoonest),
    past: inPhase("over").sort(byNewest),
  };
}

/** How many past events Home lists before sending the player to the event history. */
export const PAST_SHOWN = 3;
