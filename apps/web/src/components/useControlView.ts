"use client";
import type { Language } from "@questify/shared";
import { useCallback, useEffect, useState } from "react";
import { startBeat } from "#src/lib/beat.ts";
import { CONTROL_REFRESH_MS, controlViewOf, type ControlView } from "#src/lib/control-room.ts";
import { FROM_A_TIMER, requestJson } from "#src/lib/post-json.ts";
import { saysEnded } from "#src/lib/session-ended.ts";

/**
 * The control room's numbers, feed and per-quest completions, read every 5 seconds while the tab is shown and once more
 * when it comes back (polling, no stream: ADR-365). A failed read keeps the last good one and says since when; one
 * read runs at a time, so a slow answer never piles requests up. Nobody presses for these reads, so none of them keeps
 * the session alive (CP12).
 */
export function useControlView(language: Language, url: string) {
  const [view, setView] = useState<ControlView | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  /** Counts the presses of "Try again": each starts the reading over at once. */
  const [round, setRound] = useState(0);
  useEffect(() => {
    // Both flags belong to this run of the effect: under Strict Mode a shared one made the second run skip its first
    // read while the first run's answer was already discarded.
    let current = true;
    let reading = false;
    const read = async () => {
      if (reading) {
        return;
      }
      reading = true;
      const result = await requestJson("GET", url, undefined, FROM_A_TIMER);
      reading = false;
      if (!current || saysEnded(result.status ?? 0, result.body)) {
        return;
      }
      const parsed = result.ok ? controlViewOf(result.body) : undefined;
      setFailed(parsed === undefined);
      if (parsed !== undefined) {
        setView(parsed);
        setUpdatedAt(Date.now());
      }
    };
    void read();
    const stop = startBeat(() => void read(), CONTROL_REFRESH_MS);
    return () => {
      current = false;
      stop();
    };
  }, [language, url, round]);
  const again = useCallback(() => setRound((count) => count + 1), []);
  return { view, updatedAt, failed, again };
}
