import { router, useIsFocused } from "expo-router";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { api, keyValueStore } from "#src/api/app-session.ts";
import { useFresh } from "#src/api/use-fresh.ts";
import { nextBoundary } from "#src/event/countdown.ts";
import { useEvent } from "#src/event/EventContext.tsx";
import {
  fetchHome,
  fetchRanking,
  type HomeAnswer,
  type RankingAnswer,
} from "#src/event/home-api.ts";
import { dropHome, keepHome, keptHome } from "#src/event/kept-homes.ts";
import { forget } from "#src/event/launch.ts";
import { useLive } from "#src/event/LiveContext.tsx";
import { asksBalance, recallBalance } from "#src/event/purse.ts";
import { pursedBy } from "#src/event/purse-read.ts";
import { nextShopBoundary } from "#src/event/shop-window.ts";

/** How often Home reads itself again while a request waits for the organizer; the answer comes by push as well. */
const WAITING_REFRESH_MS = 15_000;
/** When a ranking that could not be read is asked for again. After the last time only a look or a pull asks. */
const RANKING_AGAIN_MS = [5_000, 15_000, 45_000] as const;

/** What Home stands on: the event as this player has it, its suspension, or that it could not be read. */
export type HomeState = Extract<HomeAnswer, { kind: "home" | "unavailable" | "network" }>;

/** An event that is no longer this player's is forgotten; a rehearsal account that ended says so (T-211). */
async function leave(eventId: string, wasRehearsal: boolean): Promise<void> {
  await forget(keyValueStore, eventId);
  router.replace(
    wasRehearsal ? { pathname: "/home", params: { notice: "rehearsalEnded" } } : "/home",
  );
}

/** Reads Home once. The event's own states come back; an answer that ends the visit leads away and gives nothing. */
function useRead(eventId: string, wasRehearsal: RefObject<boolean>) {
  return useCallback(async (): Promise<HomeState | null> => {
    const noteBalance = asksBalance();
    const read = await fetchHome(
      api.session,
      eventId,
      (body) => void keepHome(keyValueStore, eventId, body, Date.now()),
    );
    if (read.kind === "signed_out") router.replace("/home");
    else if (read.kind === "gone") await leave(eventId, wasRehearsal.current);
    else {
      if (read.kind === "home") {
        wasRehearsal.current = read.home.event.rehearsal;
        // Told here and not by the page: the bar of every tab shows it, also when Home was left before its answer came.
        pursedBy(read.home, eventId, noteBalance);
      }
      // It may come back (T-701): the event stays on the player's list, only the app no longer opens on it.
      if (read.kind === "unavailable") await dropHome(keyValueStore, eventId);
      return read;
    }
    return null;
  }, [eventId, wasRehearsal]);
}

/**
 * Calls `read` just after the next moment that changes what Home says: the event's start or end, the shop's close. All
 * players ask at that moment, so one who gets no answer asks again until the server has turned the page.
 */
function useBoundaries(state: HomeState | undefined, read: () => Promise<void>): void {
  const { clockOffsetMs } = useLive();
  const [asked, setAsked] = useState(0);
  const home = state?.kind === "home" ? state.home : undefined;
  const event = home?.event;
  const shopWindow = home?.shopWindow ?? null;
  useEffect(() => {
    const now = Date.now() + clockOffsetMs;
    const waits = [
      event === undefined ? null : nextBoundary(event, now),
      nextShopBoundary(shopWindow, now),
    ].filter((wait): wait is number => wait !== null);
    if (waits.length === 0) return undefined;
    const once = () => void read().finally(() => setAsked((count) => count + 1));
    const timer = setTimeout(once, Math.min(...waits));
    return () => clearTimeout(timer);
  }, [event, shopWindow, read, clockOffsetMs, asked]);
}

/** What stands on Home of the ranking, and how often in a row it could not be read. */
type Places = Readonly<{ answer: RankingAnswer | undefined; failed: number }>;

/** The event's ranking, beside its Home. One that could not be read is asked for alone, a few times and later each time. */
function useRanking(eventId: string, looked: boolean) {
  const [{ answer, failed }, setPlaces] = useState<Places>({ answer: undefined, failed: 0 });
  const read = useCallback(
    async (on: boolean) => {
      const found: RankingAnswer = on ? await fetchRanking(api.session, eventId) : { kind: "off" };
      setPlaces((now) => {
        if (found.kind !== "network") return { answer: found, failed: 0 };
        // One that could not be read again leaves the one that stands there.
        const stands = now.answer?.kind === "ranking";
        return { answer: stands ? now.answer : found, failed: now.failed + 1 };
      });
    },
    [eventId],
  );
  const wait = looked && answer?.kind === "network" ? RANKING_AGAIN_MS[failed - 1] : undefined;
  useEffect(() => {
    if (wait === undefined) return undefined;
    const timer = setTimeout(() => void read(true), wait);
    return () => clearTimeout(timer);
  }, [wait, read]);
  return { ranking: answer, readRanking: read };
}

/**
 * An event's Home and its ranking, read whenever a person looks at it again (`useFresh`), after a payment made over it, and
 * when the event changes by the clock. What this phone last saw stands there at once, and stays while nothing gets through.
 */
export function useHome(eventId: string) {
  const [state, setState] = useState<HomeState | undefined>(undefined);
  const wasRehearsal = useRef(false);
  useEffect(() => {
    let here = true;
    void keptHome(keyValueStore, eventId).then((home) => {
      if (!here || home === undefined) return;
      wasRehearsal.current ||= home.event.rehearsal;
      pursedBy(home, eventId, recallBalance);
      setState((now) =>
        now === undefined || now.kind === "network" ? { kind: "home", home } : now,
      );
    });
    return () => {
      here = false;
    };
  }, [eventId]);
  const looked = useIsFocused();
  const { ranking, readRanking } = useRanking(eventId, looked);
  const read = useRead(eventId, wasRehearsal);
  const turns = useRef({ asked: 0, shown: 0 });
  const load = useCallback(async () => {
    turns.current.asked += 1;
    const turn = turns.current.asked;
    const found = await read();
    // An answer that was overtaken by a later one says what was, not what is.
    if (found === null || turn < turns.current.shown) return;
    turns.current.shown = turn;
    setState((now) => (found.kind === "network" && now !== undefined ? now : found));
    if (found.kind === "home" && found.home.standing.status === "active")
      await readRanking(found.home.rankingOn);
  }, [read, readRanking]);
  const again = useFresh(load);
  // A vote on the live poll's card pays over this tab, so the focus never changes (T-306).
  const { paidCount } = useEvent();
  useEffect(() => {
    if (paidCount > 0) void load();
  }, [paidCount, load]);
  const waits = looked && state?.kind === "home" && state.home.standing.status === "pending";
  useEffect(() => {
    if (!waits) return undefined;
    const timer = setInterval(() => void load(), WAITING_REFRESH_MS);
    return () => clearInterval(timer);
  }, [waits, load]);
  useBoundaries(state, load);
  return { state, ranking, again };
}
