"use client";

import { useEventInfo } from "#src/components/organizer/EventScope.tsx";
import { roomStage, type RoomStage } from "#src/lib/room.ts";

/** Whether the person who looks owns the event, and whether it is still to come, live or over. */
export function useStage(): Readonly<{ owner: boolean; stage: RoomStage }> {
  const info = useEventInfo();
  return { owner: info?.owner === true, stage: roomStage(info?.facts?.statusNow) };
}
