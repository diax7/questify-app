import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, keyValueStore } from "#src/api/app-session.ts";
import { oneAtATime } from "#src/api/one-at-a-time.ts";
import { useReturn } from "#src/api/use-fresh.ts";
import {
  dropShift,
  keepShift,
  keptShift,
  type PickedStation,
  type Shift,
} from "#src/operator/kept-shift.ts";
import { fetchOperatorEvents } from "#src/operator/operator-api.ts";
import { useHere } from "#src/operator/use-every.ts";

const NOTHING: Shift = { event: null, station: null };

/**
 * This operator's event and station. What the phone kept opens the mode at once, also without a connection; the server's
 * answer then takes its place. Someone who is no operator there any more leaves, and the phone forgets the shift.
 */
export function useShift(eventId: string) {
  /** Undefined until the phone's own copy has been looked for. */
  const [shift, setShift] = useState<Shift>();
  const [failed, setFailed] = useState(false);
  const here = useHere();

  const change = useCallback(
    (part: Partial<Shift>) => {
      setShift((now) => ({ ...(now ?? NOTHING), ...part }));
      void keepShift(keyValueStore, eventId, part, Date.now());
    },
    [eventId],
  );

  /** FR-905: the owner took this operator off the event. */
  const removed = useCallback(() => {
    if (!here.current) return;
    void dropShift(keyValueStore, eventId);
    router.replace({ pathname: "/home", params: { notice: "operatorRemoved" } });
  }, [eventId, here]);

  const read = useCallback(async () => {
    const answer = await fetchOperatorEvents(api.session);
    if (!here.current) return;
    if (answer.kind === "signed_out") return router.replace("/home");
    setFailed(answer.kind !== "events");
    if (answer.kind !== "events") return;
    const event = answer.events.find((item) => item.eventId === eventId);
    if (event === undefined) removed();
    else change({ event });
  }, [change, eventId, here, removed]);

  const refresh = useMemo(() => oneAtATime(read), [read]);
  useEffect(() => {
    void keptShift(keyValueStore, eventId).then((kept) => {
      if (!here.current) return;
      // The server may have been quicker.
      setShift((now) => (now?.event ? now : kept));
      void refresh();
    });
  }, [eventId, here, refresh]);
  useReturn(refresh);

  const pickStation = useCallback((station: PickedStation | null) => change({ station }), [change]);
  return {
    event: shift?.event ?? undefined,
    station: shift?.station ?? null,
    failed: failed && shift?.event === null,
    refresh,
    pickStation,
    removed,
  };
}
