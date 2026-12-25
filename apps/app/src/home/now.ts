import type { MyEvent, Recent } from "#src/event/launch.ts";

/** Where an event stands in time, whatever the player's part in it. */
export type Phase = "live" | "soon" | "over";

/** What stands open at the crossroads: one event, and what the player can do about it. */
export type Now<E extends MyEvent = MyEvent> = Readonly<{
  /** `waiting`: the organizer has not let the player in yet. */
  state: Phase | "waiting";
  event: E;
}>;

/** How long an event that is over still stands at the crossroads, for its story; then the way to a new one is open again. */
const LINGERS = 14 * 86_400_000;
/** An event the player may enter and that begins within this time is nearer than one that still waits for a yes. */
const NEAR = 12 * 3_600_000;

const instant = (value: string | null | undefined): number =>
  value === null || value === undefined ? Number.NaN : Date.parse(value);

/** The server's word for the status, moved on by the clock when the list was read before the start or the end. */
export function phaseOf(event: MyEvent, now: number): Phase {
  const { statusNow } = event;
  if (statusNow === "ended" || statusNow === "archived") return "over";
  if (statusNow === "draft") return "soon";
  if (now >= instant(event.endsAt)) return "over";
  return statusNow === "live" || now >= instant(event.startsAt) ? "live" : "soon";
}

type Rank<E> = (event: E) => number;

/** The event with the lowest rank; of equal ones the first. A rank that is no number comes last. */
function least<E>(events: readonly E[], ...ranks: readonly Rank<E>[]): E | undefined {
  const rankOf = (event: E, rank: Rank<E>) => {
    const value = rank(event);
    return Number.isNaN(value) ? Number.POSITIVE_INFINITY : value;
  };
  return [...events].sort((a, b) => {
    for (const rank of ranks) {
      const [first, second] = [rankOf(a, rank), rankOf(b, rank)];
      if (first !== second) return first < second ? -1 : 1;
    }
    return 0;
  })[0];
}

const ends = (event: MyEvent) => instant(event.endsAt);
const starts = (event: MyEvent) => instant(event.startsAt);

/**
 * The one event Home is about: the live one opened last on this phone, else the live one that ends first; then one that
 * begins within hours; then one that is live and waits for the organizer; then the next to begin; then the one that has
 * just ended, for its story. A request that was declined is never it. Null when there is none: the crossroads then point
 * at the way into an event.
 */
export function nowOf<E extends MyEvent>(
  events: readonly E[],
  recent: Recent,
  now: number,
): Now<E> | null {
  const inPhase = (phase: Phase, status: MyEvent["status"]) =>
    events.filter((event) => event.status === status && phaseOf(event, now) === phase);
  const coming = inPhase("soon", "active");
  const near = coming.filter((event) => starts(event) - now < NEAR);
  const next = least([...coming, ...inPhase("soon", "pending")], starts);
  // An event that says no end is not known to have just ended.
  const ended = inPhase("over", "active").filter((event) => now - ends(event) < LINGERS);
  const ways: readonly (readonly [Now["state"], E | undefined])[] = [
    ["live", least(inPhase("live", "active"), ({ id }) => -(recent[id] ?? 0), ends)],
    ["soon", least(near, starts)],
    ["waiting", least(inPhase("live", "pending"), ends)],
    [next?.status === "pending" ? "waiting" : "soon", next],
    ["over", least(ended, (event) => -ends(event))],
  ];
  for (const [state, event] of ways) if (event !== undefined) return { state, event };
  return null;
}
