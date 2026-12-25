import { Redirect } from "expo-router";
import { useEvent } from "#src/event/EventContext.tsx";
import { Souk } from "#src/souk/Souk.tsx";

/** The Rewards tab. With the shop switched off, what was reserved before still stands on Home. */
export default function RewardsScreen() {
  const { eventId, featureOn } = useEvent();
  if (!featureOn("shop")) return <Redirect href={`/event/${eventId}`} />;
  return <Souk key={eventId} eventId={eventId} />;
}
