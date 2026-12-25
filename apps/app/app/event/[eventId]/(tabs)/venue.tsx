import { eventDock } from "@questify/shared";
import { Redirect, useLocalSearchParams } from "expo-router";
import { useEvent } from "#src/event/EventContext.tsx";
import { MapTab } from "#src/places/MapPage.tsx";

/** The Map tab. A link to a place brings its map and its pin along. */
export default function VenueTab() {
  const { eventId, featureOn, layout } = useEvent();
  const { map, pin } = useLocalSearchParams<{ map?: string; pin?: string }>();
  if (!eventDock(featureOn, layout.bar).includes("map"))
    return <Redirect href={`/event/${eventId}`} />;
  return <MapTab asked={{ map, pin }} />;
}
