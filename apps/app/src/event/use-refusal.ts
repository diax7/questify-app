import { useCallback, useEffect, useState } from "react";
import { spanText } from "#src/event/countdown.ts";
import type { Refused } from "#src/event/outcome-text.ts";
import { useI18n } from "#src/i18n/provider.tsx";

const MINUTE = 60_000;

/** Why the last answer on a quest's page paid nothing, and how long another one is no use. */
export type Refusal = Readonly<{
  refused: Refused | null;
  /** After too many tries: how long the next one has to wait, in whole minutes; null while nothing holds it back. */
  wait: string | null;
}>;

/** How long an answer sends its player away for; 0 when it does not, or when the server did not say. */
const pauseOf = (answer: Refused | null): number =>
  answer?.kind === "wait" ? (answer.seconds ?? 0) * 1000 : 0;

/**
 * What a form does with an answer that was refused: `refuse(answer)` notes it, and `refuse(null)` forgets it, once what
 * was answered changes. A wait goes on also while another code is being typed, and ends by itself.
 */
export function useRefusal(): Refusal & Readonly<{ refuse: (answer: Refused | null) => void }> {
  const { language } = useI18n();
  const [refused, setRefused] = useState<Refused | null>(null);
  const [until, setUntil] = useState(0);
  const [now, setNow] = useState(0);
  const refuse = useCallback((answer: Refused | null) => {
    const pause = pauseOf(answer);
    setRefused(pause > 0 ? null : answer);
    if (pause === 0) return;
    setNow(Date.now());
    setUntil(Date.now() + pause);
  }, []);
  const left = until - now;
  const waits = left > 0;
  useEffect(() => {
    if (!waits) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [waits]);
  const wait = waits ? spanText(Math.ceil(left / MINUTE) * MINUTE, language) : null;
  return { refused, wait, refuse };
}
