"use client";

import { createContext, useContext } from "react";
import { useEventInfo } from "#src/components/organizer/EventScope.tsx";

const ZoneContext = createContext<string | null>(null);

/** Around a part that shows one event on a page outside it, as Home does: its times are told in this zone. */
export const ZoneScope = ZoneContext.Provider;

/** The zone the surrounding event's times are told in; Riyadh while the event could not be read. */
export function useEventZone(): string {
  const told = useContext(ZoneContext);
  const inside = useEventInfo()?.facts?.timezone;
  return told ?? inside ?? "Asia/Riyadh";
}
