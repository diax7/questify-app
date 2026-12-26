import type { Home } from "#src/event/home-api.ts";

/** Whether the event is over, as the server's own status says it. */
export const isOver = (statusNow: string): boolean =>
  statusNow === "ended" || statusNow === "archived";

/** Where an event stands: it runs, has not begun, or is over. */
export type EventStatus = "live" | "before" | "over";

/** What an answer said of the event: how it stood then, and until when it runs. */
export type Said = Readonly<{ statusNow: string; endsAt?: string | null }>;

/**
 * How the event stands by all that was said of it, however old each answer is; undefined while nobody said anything. An
 * event that has ended never runs again, so one answer that knows of its end is enough; it can come before its time. A
 * running one only ever gets a later end, so it is over by the clock once every end that was named has passed.
 */
export function statusOf(
  answers: readonly (Said | null | undefined)[],
  now: number,
): EventStatus | undefined {
  const said = answers.filter((one) => one !== null && one !== undefined);
  if (said.length === 0) return undefined;
  if (said.some(({ statusNow }) => isOver(statusNow))) return "over";
  const runs = said.filter(({ statusNow }) => statusNow === "live");
  if (runs.length === 0) return "before";
  return runs.every(({ endsAt }) => Date.parse(endsAt ?? "") <= now) ? "over" : "live";
}

/**
 * Whether the event is over and its results are still to come: a check can still change every place. From the end until
 * the winners are out nobody's place and no medal is shown anywhere, only the points and "Results soon" (ADR-906).
 */
export const resultsSoon = ({
  event: { statusNow },
  finale,
  rankingOn,
}: Readonly<{
  event: Pick<Home["event"], "statusNow">;
  finale: Home["finale"];
  rankingOn: boolean;
}>): boolean => rankingOn && isOver(statusNow) && finale === null;
