import type { EventStatus, EventView } from "#src/lib/events.ts";

/** The states of an event in the order its organizer looks for them; the filter over the list uses the same. */
export const STATUSES = ["live", "scheduled", "draft", "ended", "archived"] as const;

type Dated = Pick<EventView, "statusNow" | "startsAt" | "endsAt">;

type Order = (one: Dated, other: Dated) => number;

const firstToEnd: Order = (one, other) => Date.parse(one.endsAt) - Date.parse(other.endsAt);
const firstToStart: Order = (one, other) => Date.parse(one.startsAt) - Date.parse(other.startsAt);
const lastToEnd: Order = (one, other) => firstToEnd(other, one);

/** Inside one state: what ends or starts first stands first, and after the end the latest. */
const WITHIN: Readonly<Record<EventStatus, Order>> = {
  live: firstToEnd,
  scheduled: firstToStart,
  draft: firstToStart,
  ended: lastToEnd,
  archived: lastToEnd,
};

/**
 * An organizer's events by what matters now: what runs, what comes next, what is being made, what is over. A draft whose
 * day has passed was left lying, so it stands after those that can still be held.
 */
export const byState = <Item extends Dated>(
  events: readonly Item[],
  now: number,
): readonly Item[] => {
  const passed = ({ endsAt }: Item): boolean => Date.parse(endsAt) < now;
  return STATUSES.flatMap((status) => {
    const own = events.filter(({ statusNow }) => statusNow === status).toSorted(WITHIN[status]);
    return status === "draft"
      ? [...own.filter((event) => !passed(event)), ...own.filter(passed).toReversed()]
      : own;
  });
};
