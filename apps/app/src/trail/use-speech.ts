import { useEffect, useMemo, useState } from "react";
import { useTerms } from "#src/event/EventContext.tsx";
import { useLive } from "#src/event/LiveContext.tsx";
import type { QuestsView } from "#src/event/quests-api.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import type { Speech } from "#src/trail/stop-state.ts";
import { countsTime } from "#src/trail/trail-items.ts";

const MINUTE = 60_000;

/** The server's time as of the newest list, and anew each minute while something on the trail counts it. */
function useNow(view: QuestsView, clockOffsetMs: number): number {
  const counts = countsTime(view.categories);
  const [now, setNow] = useState(() => ({ view, at: Date.now() }));
  if (now.view !== view) setNow({ view, at: Date.now() });
  useEffect(() => {
    if (!counts) return;
    const timer = setInterval(() => setNow((last) => ({ ...last, at: Date.now() })), MINUTE);
    return () => clearInterval(timer);
  }, [counts]);
  return now.at + clockOffsetMs;
}

/** What the words of the trail are made with. */
export function useSpeech(view: QuestsView): Speech {
  const { t, language } = useI18n();
  const terms = useTerms();
  const { firstBonus: live, clockOffsetMs } = useLive();
  const now = useNow(view, clockOffsetMs);
  const { timezone: timeZone } = view.event;
  return useMemo(
    () => ({ t, language, timeZone, terms, live, now }),
    [t, language, timeZone, terms, live, now],
  );
}
