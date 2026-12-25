import { useIsFocused } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { keyValueStore } from "#src/api/app-session.ts";
import { useCalm } from "#src/components/sheet-count.ts";
import type { Finale } from "#src/event/finale.ts";
import { awaitFinale, finaleAhead, noteFinale } from "#src/event/finale-memory.ts";
import { beat } from "#src/motion/timing.ts";

/**
 * Whether the winners of an event are shown now (FR-407): the first time Home reads that they are known, once on a phone
 * that has opened the event before, and only over a calm screen (ADR-877). `finale` is null while Home knows of none.
 */
export function useFinale(
  eventId: string,
  finale: Finale | null,
): Readonly<{ open: boolean; close: () => void }> {
  /** The event whose winners this player has not seen yet, and the one they see now. */
  const [waits, setWaits] = useState<string | null>(null);
  const [shown, setShown] = useState<string | null>(null);
  const known = finale !== null;
  const calm = useCalm();
  const looked = useIsFocused();
  useEffect(() => {
    if (!known) {
      void awaitFinale(keyValueStore, eventId);
      return undefined;
    }
    let current = true;
    void finaleAhead(keyValueStore, eventId).then((ahead) => {
      if (current) setWaits(ahead ? eventId : null);
    });
    return () => {
      current = false;
    };
  }, [eventId, known]);
  const due = waits === eventId && calm && looked;
  useEffect(() => {
    if (!due) return undefined;
    const timer = setTimeout(() => {
      setWaits(null);
      setShown(eventId);
      // Noted as it opens: whoever closes the app over it has seen it too.
      void noteFinale(keyValueStore, eventId);
    }, beat.count);
    return () => clearTimeout(timer);
  }, [due, eventId]);
  return { open: shown === eventId, close: useCallback(() => setShown(null), []) };
}
