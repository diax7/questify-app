import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "#src/api/app-session.ts";
import { oneAtATime } from "#src/api/one-at-a-time.ts";
import { onReturn } from "#src/api/use-fresh.ts";
import { codeTurn, fetchScreenCode, type CodeTurn } from "#src/operator/devices.ts";
import { useOperator } from "#src/operator/OperatorContext.tsx";
import type { Result } from "#src/operator/ResultCover.tsx";
import { useTrouble } from "#src/operator/use-answer.tsx";

/** What stands on the phone now. `trouble` is what came instead of an answer, while there is no code to show. */
export type Shown = Readonly<{ turn: CodeTurn; trouble: Result | null }>;

export type ScreenCodeRead = Readonly<{
  /** Null before the first answer. */
  shown: Shown | null;
  /** Asks at once, for a person who does not want to wait for the next time. */
  again: () => void;
  /** That question is on its way. */
  waits: boolean;
}>;

/**
 * One quest's code on the operator's own phone (FR-314): read, shown, and read again when it changes plus a jitter,
 * timed from each answer and never by the phone's clock. Back in front of someone, or online again, it is read at once.
 */
export function useScreenCode(questId: string): ScreenCodeRead {
  const { eventId } = useOperator();
  const words = useTrouble("state.failed");
  const latest = useRef(words);
  latest.current = words;
  const [shown, setShown] = useState<Shown | null>(null);
  const [waits, setWaits] = useState(false);
  const asks = useRef<() => Promise<void>>(() => Promise.resolve());
  useEffect(() => {
    let here = true;
    let held: CodeTurn["code"] = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read: () => Promise<void> = oneAtATime(async () => {
      clearTimeout(timer);
      const answer = await fetchScreenCode(api.session, eventId, questId);
      if (!here) return;
      const turn = codeTurn(answer, held, Date.now(), Math.random());
      held = turn.code;
      const failed = answer.kind !== "code" && answer.kind !== "shut";
      setShown({ turn, trouble: failed ? latest.current(answer) : null });
      timer = setTimeout(() => void read(), turn.askInMs);
    });
    asks.current = read;
    void read();
    const stop = onReturn(() => void read());
    return () => {
      here = false;
      clearTimeout(timer);
      stop();
    };
  }, [eventId, questId]);
  const again = useCallback(() => {
    setWaits(true);
    void asks.current().then(() => setWaits(false));
  }, []);
  return { shown, again, waits };
}
