import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { api } from "#src/api/app-session.ts";
import {
  LIVE_RETRY_MS,
  fetchLiveCode,
  liveCodeLifeMs,
  nextLiveFetchMs,
} from "#src/event/live-code.ts";

/** What For kiosks shows: the live code (and until when it stays the same), why there is none, or the wait. */
export type Live =
  | Readonly<{ kind: "loading" }>
  | Readonly<{ kind: "code"; code: string; changesInMs: number; at: number }>
  | Readonly<{ kind: "offline" }>
  | Readonly<{ kind: "off" }>;

/**
 * The live code loop (T-309b, ADR-242): fetch on open, again when the code changes (plus jitter), timed from each
 * answer and never by the phone's clock. Online only: nothing is cached, and without a fresh answer the code is dropped
 * once its window and grace have passed. It runs only while the screen is in front; leaving it stops the timer. A new
 * `attempt` asks at once.
 */
export function useLiveCode(attempt: number): Live {
  const [live, setLive] = useState<Live>({ kind: "loading" });
  useFocusEffect(
    useCallback(() => {
      let stopped = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      let held: Extract<Live, { kind: "code" }> | undefined;
      const later = (ms: number) => {
        timer = setTimeout(() => void read(), ms);
      };
      const read = async () => {
        const answer = await fetchLiveCode(api.session);
        if (stopped) return;
        if (answer.kind === "code") {
          held = { ...answer, at: Date.now() };
          setLive(held);
          later(nextLiveFetchMs(answer.changesInMs, Math.random()));
          return;
        }
        if (answer.kind === "off") {
          held = undefined;
          setLive({ kind: "off" });
          return;
        }
        const alive = held !== undefined && Date.now() - held.at < liveCodeLifeMs(held.changesInMs);
        if (!alive) held = undefined;
        setLive(held ?? { kind: "offline" });
        later(answer.kind === "slowed" ? answer.waitMs : LIVE_RETRY_MS);
      };
      void read();
      return () => {
        stopped = true;
        if (timer !== undefined) clearTimeout(timer);
      };
    }, [attempt]),
  );
  return live;
}
