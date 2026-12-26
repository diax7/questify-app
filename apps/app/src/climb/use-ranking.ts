import { router, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { api, keyValueStore } from "#src/api/app-session.ts";
import { useFresh, usePull, type Pull } from "#src/api/use-fresh.ts";
import {
  fetchRanking,
  type Ranking,
  type RankingAnswer,
  type RankingScope,
} from "#src/event/home-api.ts";
import { forget } from "#src/event/launch.ts";
import { front } from "#src/platform/front.ts";

/** How often the ranking is read again while a player looks at it. */
const REFRESH_MS = 15_000;
/** A page that has nothing to show asks again sooner, once; then in the same rhythm. */
const SOON_MS = 5_000;

export type RankingRead = Pull &
  Readonly<{
    /** The last good list of the chosen scope; null until there is one. */
    ranking: Ranking | null;
    /** The organizer hid the ranking. */
    off: boolean;
    /** The last read of the chosen scope did not work. */
    failed: boolean;
    again: () => Promise<void>;
    scope: RankingScope;
    choose: (scope: RankingScope) => void;
    /** Whether the event has a ranking of today (FR-610). */
    today: boolean;
  }>;

type State = Readonly<{
  lists: Partial<Record<RankingScope, Ranking>>;
  off: boolean;
  /** The lists whose last read did not work. */
  failed: Partial<Record<RankingScope, boolean>>;
  today: boolean;
}>;

const NOTHING: State = { lists: {}, off: false, failed: {}, today: false };

/** What an answer changes. A read that fails takes nothing away: the last good list stays, whatever the connection does. */
function rankingAfter(before: State, scope: RankingScope, answer: RankingAnswer): State {
  const failed = { ...before.failed, [scope]: false };
  switch (answer.kind) {
    case "ranking":
      return {
        lists: { ...before.lists, [scope]: answer.ranking },
        off: false,
        failed,
        today: answer.ranking.today,
      };
    case "off":
      return { ...before, off: true, failed };
    case "today_off":
      return { ...before, today: false };
    default:
      return { ...before, failed: { ...failed, [scope]: true } };
  }
}

/**
 * The event's ranking, or today's (FR-610): read when the page is looked at, comes back or is pulled, and every 15 seconds
 * while a person has it before them, one read at a time. An answer that comes after the player chose the other list is
 * dropped, and so is one that a newer answer has overtaken. `beside` is read with it, each time.
 */
export function useRanking(
  eventId: string,
  beside: () => Promise<unknown> = async () => undefined,
): RankingRead {
  const other = useRef(beside);
  other.current = beside;
  const [scope, setScope] = useState<RankingScope>("event");
  const [state, setState] = useState<State>(NOTHING);
  const chosen = useRef(scope);
  chosen.current = scope;
  /** False once the player has gone: a late answer must not move the page they are on now. */
  const here = useRef(false);
  /** How many reads have begun, and the newest of them that has its answer. */
  const reads = useRef({ begun: 0, answered: 0 });

  const read = useCallback(async () => {
    const number = (reads.current.begun += 1);
    const [answer] = await Promise.all([
      fetchRanking(api.session, eventId, scope),
      other.current(),
    ]);
    if (!here.current || chosen.current !== scope || number < reads.current.answered) return;
    reads.current.answered = number;
    if (answer.kind === "gone" || answer.kind === "signed_out") {
      here.current = false;
      if (answer.kind === "gone") await forget(keyValueStore, eventId);
      router.replace("/home");
      return;
    }
    if (answer.kind === "today_off") setScope("event");
    setState((before) => rankingAfter(before, scope, answer));
  }, [eventId, scope]);

  const again = useFresh(read);
  useFocusEffect(
    useCallback(() => {
      here.current = true;
      const timer = setInterval(() => (front.here() ? void again() : undefined), REFRESH_MS);
      return () => {
        here.current = false;
        clearInterval(timer);
      };
    }, [again]),
  );
  const { lists, off, today } = state;
  const failed = state.failed[scope] === true;
  const empty = failed && lists[scope] === undefined;
  useFocusEffect(
    useCallback(() => {
      if (!empty) return undefined;
      const timer = setTimeout(() => void again(), SOON_MS);
      return () => clearTimeout(timer);
    }, [empty, again]),
  );
  const pull = usePull(again);
  return {
    ...pull,
    ranking: lists[scope] ?? null,
    off,
    failed,
    again,
    scope,
    choose: setScope,
    today,
  };
}
