"use client";

import { useEffect, useState } from "react";
import { useEventInfo } from "#src/components/organizer/EventScope.tsx";
import { readAudience } from "#src/lib/announcements.ts";
import { requestJson } from "#src/lib/post-json.ts";

/**
 * Whether anybody can get points now: the players while the event is live, and until it starts its rehearsal accounts
 * (FR-1721), once there are any. How many those are the event says itself; nobody is looked for in the list of people.
 */
export function useCanGive(api: string): boolean {
  const now = useEventInfo()?.facts?.statusNow;
  const before = now === "draft" || now === "scheduled";
  const [rehearsing, setRehearsing] = useState(false);
  useEffect(() => {
    if (!before) {
      return undefined;
    }
    let left = false;
    void requestJson("GET", `${api}/announcements/preview`).then((result) => {
      const audience = result.ok ? readAudience(result.body) : undefined;
      if (!left) {
        setRehearsing(audience !== undefined && audience.members > 0);
      }
    });
    return () => {
      left = true;
    };
  }, [api, before]);
  return now === "live" || (before && rehearsing);
}
