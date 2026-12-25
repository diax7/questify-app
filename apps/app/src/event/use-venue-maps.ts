import type { MemberMaps } from "@questify/shared";
import { useFocusEffect } from "expo-router";
import { useState, useCallback } from "react";
import { api } from "#src/api/app-session.ts";
import { fetchMaps } from "#src/event/maps.ts";

/** One read when an agenda or pass becomes visible. Never carry a pin over from another event. */
export function useVenueMaps(eventId: string, enabled: boolean) {
  const [maps, setMaps] = useState<{ eventId: string; data: MemberMaps }>();
  useFocusEffect(
    useCallback(() => {
      if (!enabled) return;
      let active = true;
      void fetchMaps(api.session, eventId).then((read) => {
        if (active) setMaps(read.kind === "maps" ? { eventId, data: read.data } : undefined);
      });
      return () => {
        active = false;
      };
    }, [enabled, eventId]),
  );
  return enabled && maps?.eventId === eventId ? maps.data : undefined;
}
