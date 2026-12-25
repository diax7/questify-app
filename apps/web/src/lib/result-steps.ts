import { toInstant } from "@questify/shared";
import type { EventStatus } from "#src/lib/events.ts";
import type { Place, Prize, Results, ResultsState } from "#src/lib/prizes.ts";
import type { DeskView } from "#src/lib/rewards.ts";

/**
 * What is left to do once an event is over (FR-520, FR-521, FR-1719): the owner confirms the places, then reveals the
 * winners, and the prize desk hands their prizes over.
 */
export const RESULT_STEPS = ["confirm", "reveal", "handOver"] as const;
export type ResultStep = (typeof RESULT_STEPS)[number];

/** A step that is done, the one to do now, or one whose turn has not come. */
export type StepState = "done" | "now" | "later";

/** How many steps are behind an event in each state of its results; null while it is not over and none can begin. */
const PASSED: Readonly<Record<ResultsState, number | null>> = {
  not_ended: null,
  open: 0,
  confirmed: 1,
  revealed: 2,
};

/** What the page's one button does: a new prize while the event is to come, then the next step after its end. */
export type NextAct = "add" | "confirm" | "settle" | "reveal" | "handOver" | null;

/** The step after the end that is the owner's, by where the results stand. */
const OWNERS: Readonly<Record<ResultsState, NextAct>> = {
  not_ended: null,
  open: "confirm",
  confirmed: "reveal",
  revealed: null,
};

type AfterTheEnd = Readonly<{
  results: ResultsState | null;
  owner: boolean;
  /** The server refused to confirm, because community goals still owe points: those come first. */
  paying: boolean;
  /** How many prizes wait at the desk. */
  waiting: number;
}>;

function closingAct({ results, owner, paying, waiting }: AfterTheEnd): NextAct {
  if (results === "revealed") {
    return waiting > 0 ? "handOver" : null;
  }
  if (!owner || results === null) {
    return null;
  }
  return paying && results === "open" ? "settle" : OWNERS[results];
}

/** The page's button. Who waits for a prize is there for the whole team. An archived event is only looked at. */
export function nextAct({
  status,
  ...after
}: AfterTheEnd & Readonly<{ status: EventStatus | undefined }>): NextAct {
  if (status === "draft" || status === "scheduled") {
    return "add";
  }
  return status === "ended" ? closingAct(after) : null;
}

type Prized = Pick<Place, "prize" | "prizeStatus">;

/** The prizes among the places: how many there are, how many were handed over, and how many still wait at the desk. */
export function prizesOut(places: readonly Prized[]) {
  const prizes = places.filter(({ prize }) => prize !== null);
  const count = (status: string) =>
    prizes.filter(({ prizeStatus }) => prizeStatus === status).length;
  return { all: prizes.length, given: count("handed_over"), waiting: count("reserved") };
}

/**
 * How many pieces of a prize the desk needs: one for each of its places, and once the places are settled one for each that
 * somebody took. `out` tells what became of them, from the reveal on.
 */
export function piecesOf(
  { id, rankFrom, rankTo }: Pick<Prize, "id" | "rankFrom" | "rankTo">,
  results: Pick<Results, "state" | "places"> | undefined,
): Readonly<{ needed: number; out: ReturnType<typeof prizesOut> | null }> {
  if (results?.state !== "confirmed" && results?.state !== "revealed") {
    return { needed: rankTo - rankFrom + 1, out: null };
  }
  const won = results.places.filter(({ prize }) => prize?.id === id);
  return { needed: won.length, out: results.state === "revealed" ? prizesOut(won) : null };
}

/** The first places, which stand on the podium. */
export const ON_PODIUM = 3;

type Ranked = Pick<Place, "rank" | "enrollmentId" | "score" | "prize">;

/** Whether equal points decide something: a place on the podium, or a prize that not all of them win. */
const decides = (equal: readonly Ranked[]): boolean =>
  equal.length > 1 &&
  (equal.some(({ rank }) => rank <= ON_PODIUM) ||
    new Set(equal.map(({ prize }) => prize?.id)).size > 1);

/**
 * Who has as many points as somebody else: whoever reached them first stands higher (FR-606). Told only where it decides
 * something, so that a long list of equal points stays quiet.
 */
export function tiedAmong(places: readonly Ranked[]): ReadonlySet<string> {
  const byPoints = new Map<number, Ranked[]>();
  for (const place of places) {
    const equal = byPoints.get(place.score) ?? [];
    equal.push(place);
    byPoints.set(place.score, equal);
  }
  return new Set(
    [...byPoints.values()]
      .filter(decides)
      .flat()
      .map(({ enrollmentId }) => enrollmentId),
  );
}

/** Where a step stands. The last one is done once no prize waits at the desk any more: given, or not collected in time. */
export function stepState(
  step: ResultStep,
  { state, places }: Pick<Results, "state" | "places">,
): StepState {
  const passed = PASSED[state];
  const at = RESULT_STEPS.indexOf(step);
  if (passed === null || at > passed) {
    return "later";
  }
  const over = step === "handOver" && prizesOut(places).waiting === 0;
  return at < passed || over ? "done" : "now";
}

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** What the server takes as the last moment to collect a prize (migration 0034): from an hour to 60 days from now. */
const SOONEST_MS = HOUR_MS;
const LATEST_MS = 60 * DAY_MS;

/** Whether the server takes this moment as the last one to collect a prize. */
export const deadlineFits = (at: Date, now: number): boolean =>
  at.getTime() >= now + SOONEST_MS && at.getTime() <= now + LATEST_MS;

/**
 * The deadline the form opens with: the desk's last closing (ADR-162, ADR-890), also one that the server no longer offers
 * because it is less than a day away; else what the server does offer. Null once the desk has closed for good: the winners
 * are told this day and it cannot be changed, so nobody is sent to a shut desk by a date we made up.
 */
export function offeredDeadline(
  { offered, hours }: Readonly<{ offered: string | null; hours: DeskView["hours"] }>,
  now: number,
): Date | null {
  const moments = [hours?.at(-1)?.closesAt, offered ?? undefined];
  return (
    moments
      .flatMap((iso) => (iso === undefined ? [] : [new Date(iso)]))
      .find((moment) => deadlineFits(moment, now)) ?? null
  );
}

/** The moment typed on the event's own clock; null while there is none. */
export function momentTyped(local: string, timeZone: string): Date | null {
  try {
    return toInstant(local, timeZone);
  } catch (error) {
    if (error instanceof RangeError) {
      return null;
    }
    throw error;
  }
}
