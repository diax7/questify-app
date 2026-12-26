import { useCallback, useRef, useState } from "react";
import { api, keyValueStore } from "#src/api/app-session.ts";
import { useFresh } from "#src/api/use-fresh.ts";
import { useEvent } from "#src/event/EventContext.tsx";
import { fetchHome, type Home } from "#src/event/home-api.ts";
import { keepHome } from "#src/event/kept-homes.ts";
import { statusOf, type EventStatus } from "#src/event/results-soon.ts";
import { useClock } from "#src/event/use-clock.ts";
import { useKeptHome } from "#src/event/use-help.ts";

/** How long a running event is taken to run on before Home is asked again whether it was ended before its time. */
export const RUNS_ON_MS = 60_000;

/**
 * Whether the places can be shown (ADR-906). `shown`: the event runs, or its results are out. `soon`: they are still to
 * come. `unknown` while nobody has said, `failed` when nobody could.
 */
export type Results = "shown" | "soon" | "unknown" | "failed";

/** By how the event stands and its Home; `home` is null until that is known. */
export function resultsOf(
  status: EventStatus | undefined,
  home: Pick<Home, "finale" | "rankingOn"> | null,
  failed: boolean,
): Results {
  if (status === "live" || status === "before") return "shown";
  if (home === null) return failed ? "failed" : "unknown";
  return home.rankingOn && home.finale === null ? "soon" : "shown";
}

/** How the event stands by the list of the player's events and by what Home said of it. */
function useStatus(eventId: string, homes: readonly (Home | null)[]): EventStatus | undefined {
  const { events } = useEvent();
  const listed = events?.find(({ id }) => id === eventId);
  return statusOf([listed, ...homes.map((home) => home?.event)], useClock());
}

/** What this phone saw last counts at once when the results were out then, else only while nobody answers. */
const knownOf = (fresh: Home | null, kept: Home | null, failed: boolean): Home | null =>
  fresh ?? (failed || kept?.finale ? kept : null);

/**
 * How the event stands, and what Home says about its results, for the page of the ranking. The list of the player's events
 * is as old as the visit, so Home is asked as well when the page is opened. `again` asks it each time once the event may
 * be over, and no more when the results are out; while it runs once a minute, and the ranking does not wait for that.
 */
export function useResults(eventId: string): Readonly<{
  status: EventStatus | undefined;
  results: Results;
  again: () => Promise<void>;
}> {
  const kept = useKeptHome(eventId);
  const [fresh, setFresh] = useState<Home | null>(null);
  const [failed, setFailed] = useState(false);
  const asked = useRef(0);
  const status = useStatus(eventId, [kept, fresh]);
  const known = knownOf(fresh, kept, failed);
  const out = known !== null && known.finale !== null;
  const load = useCallback(async () => {
    if (out) return;
    asked.current = Date.now();
    const answer = await fetchHome(
      api.session,
      eventId,
      (body) => void keepHome(keyValueStore, eventId, body, Date.now()),
    );
    setFailed(answer.kind !== "home");
    if (answer.kind === "home") setFresh(answer.home);
  }, [out, eventId]);
  const read = useFresh(load);
  const runs = status === "live" || status === "before";
  const again = useCallback(async () => {
    if (!runs) await read();
    else if (Date.now() - asked.current >= RUNS_ON_MS) void read();
  }, [runs, read]);
  return { status, results: resultsOf(status, known, failed), again };
}
