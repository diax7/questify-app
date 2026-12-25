import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, keyValueStore } from "#src/api/app-session.ts";
import { useFresh } from "#src/api/use-fresh.ts";
import { useInView } from "#src/components/sheet-count.ts";
import { useEvent } from "#src/event/EventContext.tsx";
import { forget } from "#src/event/launch.ts";
import { useLive } from "#src/event/LiveContext.tsx";
import { nextQuestBoundary } from "#src/event/quest-boundary.ts";
import { questsOf, useQuestList } from "#src/event/quest-list.ts";
import { fetchQuests, type QuestsAnswer, type QuestsView } from "#src/event/quests-api.ts";
import { onCompletion } from "#src/questify/completion-signal.ts";
import { askUntil } from "#src/trail/ask-until.ts";

export type Quests = Readonly<{
  /** The newest list this phone holds, so a second look at the trail stands there at once. */
  view: QuestsView | null;
  /** What the last read said; undefined until one has answered. */
  said: QuestsAnswer["kind"] | undefined;
  /** Reads again after something the player did. */
  read: () => Promise<void>;
  /** The same for a pull and for "Try again", never two at once. */
  again: () => Promise<void>;
}>;

/** When the list that comes with a finished quest is asked for again, should it have been lost. */
const LOST_AFTER_MS = [4_000, 8_000, 16_000];

/**
 * A finished quest brings the new list with it (`seal/follow.ts`). When that one is lost, this asks for it again: the
 * lantern of a quest that has just been paid for must not stay dark.
 */
function useListAfterPayment(eventId: string, again: () => Promise<void>): void {
  useEffect(() => {
    let stop = (): void => undefined;
    const leave = onCompletion(() => {
      const held = questsOf(eventId);
      stop();
      stop = askUntil(() => questsOf(eventId) !== held, again, LOST_AFTER_MS);
    });
    return () => {
      leave();
      stop();
    };
  }, [eventId, again]);
}

/** How long after a moment the clock asks: every phone in the hall comes to it at once, so not all in the same second. */
const afterMs = (): number => 1000 + Math.random() * 3000;
/** The least between two times it asks: the server may not have come to that moment yet, or could not be reached. */
const APART_MS = 30_000;
/** A timer cannot wait longer than about 24 days; a later moment is looked at again then. */
const LONGEST_MS = 24 * 60 * 60_000;

/**
 * Asks again when the clock has changed a quest, so what "starts in 1 minute" can be played a minute later. Only for a
 * player who looks at the trail: nothing is taken from under a page that lies over it, and what has passed meanwhile is
 * asked for as soon as that is gone.
 */
function useBoundaries(view: QuestsView | null, again: () => Promise<void>): void {
  const { clockOffsetMs } = useLive();
  const inView = useInView();
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    if (view === null || !inView) return undefined;
    const now = Date.now();
    const left = nextQuestBoundary(view, now + clockOffsetMs);
    if (left === null) return undefined;
    const ask = () => {
      setAsked(Date.now());
      void again();
    };
    const wait = Math.max(0, left + afterMs(), asked + APART_MS - now);
    const timer = setTimeout(ask, Math.min(wait, LONGEST_MS));
    return () => clearTimeout(timer);
  }, [view, again, inView, clockOffsetMs, asked]);
}

/**
 * The event's quests, read when the tab comes into focus, on return, when the clock changes one of them, and after a
 * payment made over it (a vote from the live card, T-306). An event that is no longer the player's is forgotten and leaves
 * for Questify's home; a failed read keeps the list that is there.
 */
export function useQuests(eventId: string): Quests {
  const view = useQuestList(eventId);
  const [said, setSaid] = useState<QuestsAnswer["kind"]>();
  const read = useCallback(async () => {
    const { kind } = await fetchQuests(api.session, eventId);
    if (kind === "gone") await forget(keyValueStore, eventId);
    if (kind === "gone" || kind === "signed_out") router.replace("/home");
    else setSaid(kind);
  }, [eventId]);
  const again = useFresh(read);
  useListAfterPayment(eventId, again);
  useBoundaries(view, again);
  const { paidCount } = useEvent();
  // What was paid before the tab was opened is in its first read already.
  const paid = useRef(paidCount);
  useEffect(() => {
    if (paid.current === paidCount) return;
    paid.current = paidCount;
    void read();
  }, [paidCount, read]);
  return { view, said, read, again };
}
