import { useSegments } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { keyValueStore } from "#src/api/app-session.ts";
import { useCalm } from "#src/components/sheet-count.ts";
import { nextCard, soFar, type LiveCard, type NextCard } from "#src/event/live-card.ts";
import { useLive } from "#src/event/LiveContext.tsx";
import { useUnsent } from "#src/event/my-answers.ts";
import { cardsMayCome, NOTHING_LIVE, type LiveState } from "#src/event/polls.ts";
import {
  noteSeenPolls,
  noteTold,
  recallToldCards,
  useToldCards,
  type ToldCards,
} from "#src/event/told-cards.ts";
import { usePaidRound } from "#src/event/use-finished-rounds.ts";
import { beat } from "#src/motion/timing.ts";

/** What this phone has told of the event. One that meets it for the first time only notes what has happened so far. */
function useTold(eventId: string, live: LiveState): ToldCards | null {
  const memory = useToldCards(eventId);
  useEffect(() => {
    void recallToldCards(keyValueStore, eventId);
  }, [eventId]);
  const first = memory !== null && memory.told === undefined && live !== NOTHING_LIVE;
  useEffect(() => {
    if (!first) return;
    const { told, seen } = soFar(live);
    void noteSeenPolls(keyValueStore, eventId, seen).then(() =>
      noteTold(keyValueStore, eventId, told),
    );
  }, [first, live, eventId]);
  return memory;
}

/** Opens what is due once the screen has been calm for a moment: a lantern that is just being lit is seen first. */
function useDue(next: NextCard | null, open: (next: NextCard) => void): void {
  const due = next !== null;
  const latest = useRef<() => void>(() => undefined);
  latest.current = () => {
    if (next !== null) open(next);
  };
  useEffect(() => {
    if (!due) return undefined;
    const timer = setTimeout(() => latest.current(), beat.dusk);
    return () => clearTimeout(timer);
  }, [due]);
}

/**
 * The card that is open over the event's tabs, one at a time and each once on this phone (ADR-877). The next one comes
 * when the screen has been calm for a moment; `came` hears of it as it opens.
 */
export function useLiveCard(
  eventId: string,
  came: (next: NextCard) => void,
): Readonly<{ card: LiveCard | null; close: () => void }> {
  const live = useLive();
  const memory = useTold(eventId, live);
  const round = usePaidRound(eventId);
  const unsent = useUnsent(eventId);
  const segments = useSegments();
  const calm = useCalm() && cardsMayCome(segments);
  const [card, setCard] = useState<LiveCard | null>(null);
  const next = nextCard({ live, round, unsent, memory });
  useDue(card === null && calm ? next : null, (due) => {
    // Noted as it opens: whoever closes the app over it has seen it too.
    if (due.card.kind === "poll") void noteSeenPolls(keyValueStore, eventId, [due.card.questId]);
    if (due.tells.length > 0) void noteTold(keyValueStore, eventId, due.tells);
    setCard(due.card);
    came(due);
  });
  const close = useCallback(() => setCard(null), []);
  return { card, close };
}
