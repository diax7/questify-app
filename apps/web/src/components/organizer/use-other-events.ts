"use client";

import { useRef, useState } from "react";
import type { EventView } from "#src/lib/events.ts";
import { requestJson } from "#src/lib/post-json.ts";

/** Opening the switcher and then the search is one look, not two reads. */
const FRESH_MS = 30_000;

export type OtherEvents = Readonly<{
  /** The organizer's other events, the newest first; null until they are read. */
  events: readonly EventView[] | null;
  failed: boolean;
  /** Reads them, unless that was just done. */
  ask: () => void;
}>;

/** The organizer's other events, for changing from one to another. They are read when someone first looks for one. */
export function useOtherEvents(organizerId: string, eventId: string): OtherEvents {
  const [events, setEvents] = useState<readonly EventView[] | null>(null);
  const [failed, setFailed] = useState(false);
  const asked = useRef(0);
  const ask = () => {
    if (Date.now() - asked.current < FRESH_MS) {
      return;
    }
    asked.current = Date.now();
    void requestJson("GET", `/v1/organizers/${organizerId}/events`).then((result) => {
      const read = (result.body as { events?: EventView[] } | undefined)?.events;
      const known = result.ok && Array.isArray(read);
      setFailed(!known);
      if (known) {
        setEvents(read.filter(({ id }) => id !== eventId));
      } else {
        asked.current = 0;
      }
    });
  };
  return { events, failed, ask };
}
