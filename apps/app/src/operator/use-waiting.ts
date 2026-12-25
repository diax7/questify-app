import { useEffect, useMemo, useState } from "react";
import { api } from "#src/api/app-session.ts";
import { oneAtATime } from "#src/api/one-at-a-time.ts";
import { useSignal } from "#src/api/signal.ts";
import { useReturn } from "#src/api/use-fresh.ts";
import { fetchWaiting, type Waiting } from "#src/operator/inbox.ts";
import { useEvery } from "#src/operator/use-every.ts";

/** How often the Inbox count is read while staff mode is in the foreground (T-310). */
const WAITING_REFRESH_MS = 30_000;
/** Without a connection the same small read asks every few seconds whether it is back: a queue is waiting. */
const LOST_REFRESH_MS = 3_000;

/**
 * The Inbox count: read at once, on every return, every half minute, and often while nothing gets through. Never two at
 * once: on a slow line they would pile up and stand in the way of the scans.
 */
export function useWaiting(eventId: string) {
  const [waiting, setWaiting] = useState<Waiting | undefined>(undefined);
  const lost = useSignal() === "lost";
  const refreshWaiting = useMemo(
    () =>
      oneAtATime(async () => {
        const next = await fetchWaiting(api.session, eventId);
        // A number read a moment ago says more than "could not be read"; the strip tells about the connection.
        setWaiting((now) => (next.kind === "failed" && now?.kind === "count" ? now : next));
      }),
    [eventId],
  );
  useEffect(() => void refreshWaiting(), [refreshWaiting]);
  useReturn(refreshWaiting);
  useEvery(lost ? LOST_REFRESH_MS : WAITING_REFRESH_MS, refreshWaiting);
  return { waiting, refreshWaiting };
}
