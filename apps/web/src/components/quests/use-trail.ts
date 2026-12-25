"use client";

import { eventApi } from "#src/components/organizer/EventScope.tsx";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useStage } from "#src/components/organizer/use-stage.ts";
import { isSwitchedOn, readEventLayers } from "#src/lib/event-layers.ts";
import { readTrail, trailQuests } from "#src/lib/quest-trail.ts";
import { useNow } from "#src/lib/use-now.ts";

/** The event's quests as its team reads them: what each still lacks, and what can be done with it now. */
export function useTrail(place: Readonly<{ organizerId: string; eventId: string }>) {
  const api = eventApi(place);
  const { stage } = useStage();
  const read = useEventRead(`${api}/quests`, readTrail, api);
  const { state: layers } = useEventRead(`${api}/features`, readEventLayers, api);
  const clock = useNow() ?? 0;
  const featureOn = (feature: string) =>
    isSwitchedOn(layers.kind === "ready" ? layers.value : undefined, feature);
  const list = read.state.kind === "ready" ? read.state.value : undefined;
  // A clock never stands behind the answer it is compared with.
  const now = read.state.kind === "ready" ? Math.max(clock, read.state.at.getTime()) : clock;
  const rows = list === undefined ? [] : trailQuests(list, { stage, featureOn }, now);
  return { read, list, rows, featureOn, stage };
}

export type TrailRead = ReturnType<typeof useTrail>;
