import { eventDock } from "@questify/shared";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { useEvent } from "#src/event/EventContext.tsx";
import { MapOver } from "#src/places/MapPage.tsx";

/**
 * Where every "show on the map" leads (FR-821). An event with the Map in its bar has one map: this goes back to that tab,
 * with the place lifted on it, and leaves nothing behind. Without the tab the map opens here.
 */
export default function MapsRoute() {
  const { eventId, featureOn, layout } = useEvent();
  const { map, pin } = useLocalSearchParams<{ map?: string; pin?: string }>();
  const tab = eventDock(featureOn, layout.bar).includes("map");
  useEffect(() => {
    if (tab)
      router.dismissTo({ pathname: "/event/[eventId]/venue", params: { eventId, map, pin } });
  }, [tab, eventId, map, pin]);
  return tab ? null : <MapOver asked={{ map, pin }} />;
}
